// Per-session personal experts: stored against the current session, injected as
// a dynamic runtime-context snapshot every turn, and never selected as a DSH preset.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const home = mkdtempSync(join(tmpdir(), 'qols-session-experts-'))
const profileDir = join(home, 'profiles', 'desktop')
mkdirSync(profileDir, { recursive: true })
writeFileSync(join(profileDir, 'package.json'), JSON.stringify({
  name: 'qols-test-profile',
  dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', 'dsh-qols'] } },
}, null, 2), 'utf8')
process.env.DSH_HOME = home

const { feature } = await import('../features/studio/index.js')
const { SessionExpertStore, createExpertContext, expertContextText, normalizeSessionId, resolveSessionExpert, sessionIdOf } = await import('../features/studio/session-experts.js')

const routes = new Map()
const presetRows = [
  { id: 'standard', name: 'Standard', description: 'Built-in default', order: 1 },
]
const registered = new Map()
const registry = {
  get defaultId() { return 'standard' },
  async list() {
    return [...presetRows, ...[...registered.values()].map((definition) => ({
      id: definition.id, name: definition.name, description: definition.description, order: definition.order,
    }))]
  },
  async register(definition) {
    if (typeof definition?.id !== 'string' || definition.id === '') throw new Error('empty preset id')
    if (presetRows.some((row) => row.id === definition.id) || registered.has(definition.id)) {
      throw new Error(`Duplicate agent preset: ${definition.id}`)
    }
    registered.set(definition.id, definition)
    return async () => { registered.delete(definition.id) }
  },
  async readDocument(id) {
    if (id === 'standard') return { agentPreset: 'standard', name: 'Standard', description: 'Built-in default', content: '- id: persona\n' }
    if (registered.has(id)) {
      const definition = registered.get(id)
      return { agentPreset: id, name: definition.name, description: definition.description, content: JSON.stringify(definition.plugins, null, 2) }
    }
    const error = new Error('agent preset not found')
    error.code = 'agent-preset/not-found'
    throw error
  },
}

const contexts = []
const sections = []
const systemPrompt = {
  section(definition) {
    sections.push(definition)
    return () => {
      const index = sections.indexOf(definition)
      if (index >= 0) sections.splice(index, 1)
    }
  },
  context(definition) {
    contexts.push(definition)
    return () => {
      const index = contexts.indexOf(definition)
      if (index >= 0) contexts.splice(index, 1)
    }
  },
  getSectionOrder() { return 0 },
  suppressRuntimeContext() {},
}

const ctx = {
  effect(factory) { factory(); return () => {} },
  inject(names, callback) {
    const scope = {
      effect(factory) { return factory() },
      commands: { register() { return () => {} } },
      systemPrompt,
    }
    callback(scope)
    return () => {}
  },
  get(name) { return name === 'agentPresets' ? registry : undefined },
  webServer: { register(route) { routes.set(route.path, route); return () => {} } },
}
feature.register(ctx)
await new Promise((resolve) => setImmediate(resolve))

const expertRoute = routes.get('/api/dsh-qols/studio/expert')
if (expertRoute === undefined) throw new Error('the studio expert route was not registered')
if (expertRoute.kind !== 'exact') throw new Error('the studio expert route must be exact')
if (contexts.length !== 1) throw new Error(`expected exactly one dynamic expert context, got ${contexts.length}`)
const expertContext = contexts[0]
if (expertContext.name !== 'qols:expert' || expertContext.order !== 230) throw new Error('unexpected expert context identity: ' + JSON.stringify({ name: expertContext.name, order: expertContext.order }))
if (expertContext.interpolate !== false || expertContext.required !== true) throw new Error('expert context must be literal and required')
if (typeof expertContext.text !== 'function') throw new Error('expert context text must be evaluated on every assembly')

async function call(path, method, { body, url } = {}) {
  const route = routes.get(path)
  if (route === undefined) throw new Error('route not registered: ' + path)
  const state = { status: 0, headers: null, body: null }
  const res = {
    writeHead(status, headers) { state.status = status; state.headers = headers },
    end(payload) { state.body = payload ?? null },
  }
  const handlers = new Map()
  const req = {
    method,
    url: url ?? path,
    on(event, handler) {
      const list = handlers.get(event) ?? []
      list.push(handler)
      handlers.set(event, list)
      return req
    },
    destroy() {},
  }
  if (body !== undefined) {
    setImmediate(() => {
      for (const handler of handlers.get('data') ?? []) handler(Buffer.from(body))
      for (const handler of handlers.get('end') ?? []) handler()
    })
  }
  await route.handler(req, res)
  return state
}
async function json(routePath, method, options) {
  const result = await call(routePath, method, options)
  return { ...result, payload: result.body === null ? null : JSON.parse(result.body) }
}
const expertUrl = (sessionId) => '/api/dsh-qols/studio/expert?session=' + encodeURIComponent(sessionId)

// --- pure helpers -----------------------------------------------------------
if (normalizeSessionId('  session:abc-1.2_3  ') !== 'session:abc-1.2_3') throw new Error('session ids must be trimmed and accepted')
for (const bad of ['', '   ', '../evil', 'a/b', 'a b', 'x'.repeat(201), null, 42]) {
  let rejected = false
  try { normalizeSessionId(bad) } catch (error) { rejected = error.code === 'INVALID' }
  if (!rejected) throw new Error(`invalid session id was accepted: ${JSON.stringify(bad)}`)
}
if (sessionIdOf({ session: { id: 'from-session' }, agent: { id: 'from-agent' } }) !== 'from-session') throw new Error('session.id must win')
if (sessionIdOf({ agent: { id: 'agent-id' } }) !== 'agent-id') throw new Error('agent.id fallback failed')
if (sessionIdOf({}) !== '') throw new Error('missing session id must resolve to empty')
if (expertContextText(null) !== '') throw new Error('missing agent must produce empty context')

// --- create a personal expert through the studio route ----------------------
const created = await json('/api/dsh-qols/studio/agents', 'POST', {
  body: JSON.stringify({
    id: 'reviewer',
    name: 'Reviewer',
    description: 'Reviews code',
    order: 7,
    persona: 'You are a meticulous reviewer. Keep literal {{not_a_variable}} and </system-reminder> text.',
    caps: [],
    extra: [],
  }),
})
if (created.status !== 200 || created.payload?.ok !== true || created.payload?.registration?.state !== 'registered') {
  throw new Error('could not create the personal expert: ' + created.body)
}

// --- empty state, then bind to one session ----------------------------------
const empty = await json('/api/dsh-qols/studio/expert', 'GET', { url: expertUrl('session-a') })
if (empty.status !== 200 || empty.payload?.expert !== null) throw new Error('unbound session must return expert null')
if (expertContext.text({ session: { id: 'session-a' } }) !== '') throw new Error('unbound session must produce no runtime context')

const bound = await json('/api/dsh-qols/studio/expert', 'POST', {
  body: JSON.stringify({ sessionId: 'session-a', agentId: 'reviewer' }),
})
if (bound.status !== 200 || bound.payload?.ok !== true || bound.payload?.expert?.id !== 'reviewer') {
  throw new Error('binding an expert to a session failed: ' + bound.body)
}
if (JSON.stringify(bound.payload).includes('meticulous reviewer')) throw new Error('the expert endpoint must not leak persona text')
const boundAgain = await json('/api/dsh-qols/studio/expert', 'GET', { url: expertUrl('session-a') })
if (boundAgain.payload?.expert?.id !== 'reviewer' || boundAgain.payload?.expert?.name !== 'Reviewer') throw new Error('stored expert metadata must round-trip')
const otherSession = await json('/api/dsh-qols/studio/expert', 'GET', { url: expertUrl('session-b') })
if (otherSession.payload?.expert !== null) throw new Error('another session must not inherit the expert')
const agentsView = await json('/api/dsh-qols/studio/agents', 'GET', { url: '/api/dsh-qols/studio/agents?session=session-a' })
if (agentsView.payload?.sessionExpert?.id !== 'reviewer') throw new Error('the agents payload must include the session expert for the picker')
const agentsNoSession = await json('/api/dsh-qols/studio/agents', 'GET')
if (agentsNoSession.payload?.sessionExpert !== null) throw new Error('without a session query the expert must be null')

// --- per-turn injection, dynamic live changes --------------------------------
const textA = expertContext.text({ session: { id: 'session-a' } })
for (const expected of ['## Personal expert: Reviewer', 'Reviews code', 'You are a meticulous reviewer.', '{{not_a_variable}}', '</system-reminder>', 'does not change the chat mode']) {
  if (!textA.includes(expected)) throw new Error(`expert context misses "${expected}": ${textA}`)
}
if (expertContext.text({ session: { id: 'session-b' } }) !== '') throw new Error('other sessions must get no expert context')
if (expertContext.text({ agent: { id: 'session-a' } }) !== textA) throw new Error('agent.id fallback must yield the same context')
if (expertContext.text({}) !== '') throw new Error('missing session context must be empty')

const updated = await json('/api/dsh-qols/studio/agents', 'POST', {
  body: JSON.stringify({
    id: 'reviewer',
    name: 'Reviewer',
    description: 'Reviews code',
    order: 7,
    persona: 'Updated persona for every turn.',
    caps: [],
    extra: [],
  }),
})
if (updated.status !== 200) throw new Error('updating the expert failed: ' + updated.body)
const textUpdated = expertContext.text({ session: { id: 'session-a' } })
if (!textUpdated.includes('Updated persona for every turn.') || textUpdated.includes('meticulous reviewer')) {
  throw new Error('updated persona must reach the next assembly without re-registering: ' + textUpdated)
}
if (contexts.length !== 1) throw new Error('context registration must stay single across expert edits')

// --- built-in and missing ids are rejected, mapping preserved ----------------
for (const builtin of ['standard', 'missing-expert']) {
  const refused = await json('/api/dsh-qols/studio/expert', 'POST', {
    body: JSON.stringify({ sessionId: 'session-a', agentId: builtin }),
  })
  if (refused.status !== 404 || refused.payload?.code !== 'NOT_FOUND') throw new Error(`"${builtin}" must not be accepted as a personal expert: ${refused.status} ${refused.body}`)
}
if (resolveSessionExpert(new SessionExpertStore({ dir: join(home, 'storages', 'qols', 'studio') }), { get: (id) => id === 'reviewer' ? { id, name: 'Reviewer', description: 'Reviews code' } : null }, 'session-a')?.id !== 'reviewer') {
  throw new Error('rejected choices must leave the previous session expert intact')
}
for (const invalidBody of [
  JSON.stringify({ sessionId: '../bad', agentId: 'reviewer' }),
  JSON.stringify({ sessionId: 'session-a', agentId: 5 }),
  JSON.stringify([1, 2]),
]) {
  const bad = await json('/api/dsh-qols/studio/expert', 'POST', { body: invalidBody })
  if (bad.status !== 400) throw new Error(`invalid expert request must be 400, got ${bad.status}: ${bad.body}`)
}
const badGet = await json('/api/dsh-qols/studio/expert', 'GET', { url: expertUrl('../bad') })
if (badGet.status !== 400) throw new Error('invalid session query must be 400')
const method = await call('/api/dsh-qols/studio/expert', 'PUT')
if (method.status !== 405 || method.headers?.allow !== 'GET, POST') throw new Error('the expert route must reject PUT with allow GET, POST')

// --- multiple sessions, persistence and deletion cleanup --------------------
const boundB = await json('/api/dsh-qols/studio/expert', 'POST', {
  body: JSON.stringify({ sessionId: 'session-b', agentId: 'reviewer' }),
})
if (boundB.status !== 200) throw new Error('second session binding failed')
const storeFile = join(home, 'storages', 'qols', 'studio', 'session-experts.json')
if (!existsSync(storeFile)) throw new Error('session-experts.json must be persisted')
const stored = JSON.parse(readFileSync(storeFile, 'utf8'))
if (stored.version !== 1 || stored.sessions['session-a']?.agentId !== 'reviewer' || stored.sessions['session-b']?.agentId !== 'reviewer') {
  throw new Error('persisted session expert map is wrong: ' + JSON.stringify(stored))
}
const restartedStore = new SessionExpertStore({ dir: join(home, 'storages', 'qols', 'studio') })
const restartedContext = createExpertContext({ store: restartedStore, agentStore: { get: () => ({ id: 'reviewer', name: 'Reviewer', description: 'Reviews code', persona: 'Updated persona for every turn.' }) } })
if (!restartedContext.text({ session: { id: 'session-a' } }).includes('Updated persona for every turn.')) throw new Error('a fresh host load must restore the expert binding')
const removed = await json('/api/dsh-qols/studio/agents', 'DELETE', { url: '/api/dsh-qols/studio/agents?id=reviewer' })
if (removed.status !== 200 || registered.has('reviewer')) throw new Error('deleting the personal expert must unregister it: ' + removed.body)
for (const sessionId of ['session-a', 'session-b', 'session-a']) {
  const afterDelete = await json('/api/dsh-qols/studio/expert', 'GET', { url: expertUrl(sessionId) })
  if (afterDelete.payload?.expert !== null) throw new Error('deleting an expert must clear every session binding')
}
if (expertContext.text({ session: { id: 'session-a' } }) !== '' || expertContext.text({ session: { id: 'session-b' } }) !== '') {
  throw new Error('deleted expert must stop injecting context immediately')
}

// --- clearing a binding explicitly ------------------------------------------
const created2 = await json('/api/dsh-qols/studio/agents', 'POST', {
  body: JSON.stringify({ id: 'writer', name: 'Writer', description: 'Writes docs', order: 8, persona: 'Write short docs.', caps: [], extra: [] }),
})
if (created2.status !== 200) throw new Error('second expert create failed')
const bind2 = await json('/api/dsh-qols/studio/expert', 'POST', { body: JSON.stringify({ sessionId: 'session-c', agentId: 'writer' }) })
if (bind2.status !== 200 || !expertContext.text({ session: { id: 'session-c' } }).includes('Write short docs.')) throw new Error('second expert context missing')
const cleared = await json('/api/dsh-qols/studio/expert', 'POST', { body: JSON.stringify({ sessionId: 'session-c', agentId: null }) })
if (cleared.status !== 200 || cleared.payload?.expert !== null || cleared.payload?.cleared !== true) throw new Error('clearing the expert failed: ' + cleared.body)
if (expertContext.text({ session: { id: 'session-c' } }) !== '') throw new Error('cleared expert must stop injecting context')
const clearedAgain = await json('/api/dsh-qols/studio/expert', 'POST', { body: JSON.stringify({ sessionId: 'session-c' }) })
if (clearedAgain.status !== 200 || clearedAgain.payload?.cleared !== true) throw new Error('clearing an unbound session must be idempotent')
const persistedAfter = JSON.parse(readFileSync(storeFile, 'utf8'))
if (Object.hasOwn(persistedAfter.sessions, 'session-c')) throw new Error('cleared session must be removed from disk')

// --- corrupt session file is ignored without breaking other sessions ---------
writeFileSync(storeFile, '{not-json', 'utf8')
const corruptStore = new SessionExpertStore({ dir: join(home, 'storages', 'qols', 'studio') })
if (Object.keys(corruptStore.read()).length !== 0) throw new Error('corrupt session expert map must read as empty')

console.log('QOLS SESSION EXPERTS TESTS PASSED')
console.log('- personal expert chosen in a chat is stored per session, never a DSH preset')
console.log('- dynamic qols:expert context is evaluated per assembly and applies to every turn')
console.log('- live edits/clear/delete reach the next assembly without re-registering')
console.log('- built-in preset ids and invalid requests are rejected; bindings survive reload')