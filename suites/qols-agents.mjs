// Studio agents: preset listing, composition view, live user-agent CRUD,
// patch snippet export and profile detection. The profile patch is a sentinel:
// the studio must never rewrite it.
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const home = mkdtempSync(join(tmpdir(), 'qols-agents-home-'))
const profileDir = join(home, 'profiles', 'desktop')
mkdirSync(profileDir, { recursive: true })
writeFileSync(join(profileDir, 'package.json'), JSON.stringify({
  name: 'qols-test-profile',
  dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', 'dsh-qols'] } },
}, null, 2), 'utf8')
const patchText = '# sentinel: the studio must never rewrite this file\n[]\n'
const patchFile = join(profileDir, 'cordis.patch.yml')
writeFileSync(patchFile, patchText, 'utf8')
process.env.DSH_HOME = home

const { feature } = await import('../features/studio/index.js')
const { buildPresetSnippet, profileInfo } = await import('../features/studio/agents.js')
const { UserAgentStore, UserAgentRuntime, capabilityEntries } = await import('../features/studio/user-agents.js')

// --- snippet builder (export affordance, unchanged contract) ----------------
const built = buildPresetSnippet({
  id: 'my-preset',
  name: "Bob's preset",
  description: 'Review work',
  order: 7,
  plugins: ['@deepseek-ai/dsh-tool-web', '@deepseek-ai/dsh-persona'],
  makeDefault: true,
})
if (!built.snippet.includes('- insert:')) throw new Error('the snippet must insert a row')
if (!built.snippet.includes('id: preset-my-preset')) throw new Error('the row id must derive from the preset id')
if (!built.snippet.includes("name: '@deepseek-ai/dsh-agent-preset'")) throw new Error('the row must name the preset plugin')
if (!built.snippet.includes("id: 'my-preset'")) throw new Error('the preset id must be quoted in config')
if (!built.snippet.includes("name: 'Bob''s preset'")) throw new Error('single quotes must be doubled in YAML')
if (!built.snippet.includes('order: 7')) throw new Error('order must be emitted as a number')
if (!built.snippet.includes("default: 'my-preset'")) throw new Error('makeDefault must patch the registry default')
if (!built.snippet.includes("- name: '@deepseek-ai/dsh-persona'")) throw new Error('every plugin must appear once')

// A preset without makeDefault must not touch the registry.
const minimal = buildPresetSnippet({ id: 'solo', plugins: ['@deepseek-ai/dsh-tool-web'] })
if (minimal.snippet.includes('agent-preset-registry')) throw new Error('minimal snippet must not patch the registry')

function expectInvalid(input, needle) {
  try {
    buildPresetSnippet(input)
  } catch (error) {
    if (error.code !== 'INVALID' || !Array.isArray(error.problems)) throw new Error('invalid input must carry code INVALID and problems')
    if (!error.problems.some((problem) => problem.includes(needle))) throw new Error(`expected a problem about ${needle}, got: ${error.problems.join('; ')}`)
    return
  }
  throw new Error('invalid input was accepted')
}
expectInvalid({ id: 'Bad Name', plugins: ['x'] }, 'kebab-case')
expectInvalid({ id: 'ok', plugins: [] }, 'at least one plugin')
expectInvalid({ id: 'ok', plugins: ['not a package!'] }, 'not a plugin package name')
expectInvalid({ id: 'ok', plugins: ['x'], order: 1001 }, 'order must be an integer')

// --- profile detection ------------------------------------------------------
const profile = profileInfo()
if (profile.active !== 'desktop') throw new Error('the profile carrying dsh-qols must be detected: ' + JSON.stringify(profile))
if (profile.patchFile !== patchFile) throw new Error('the patch file path is wrong: ' + profile.patchFile)
if (profile.patchExists !== true) throw new Error('the patch file must be reported as existing')

// --- fake registry + context ------------------------------------------------
const routes = new Map()
const presetRows = [
  { id: 'standard', name: 'Standard', description: 'Built-in default', order: 1 },
  { id: 'broken-one', description: 'Bad row', broken: 'plugin xyz is not installed' },
]
function makeRegistry(brokenIds = []) {
  const registered = new Map()
  const brokenSet = new Set(brokenIds)
  return {
    registered,
    get defaultId() { return 'standard' },
    async list() {
      return [...presetRows, ...[...registered.values()].map((definition) => ({
        id: definition.id,
        name: definition.name,
        description: definition.description,
        order: definition.order,
        ...(brokenSet.has(definition.id) ? { broken: 'activation failed: missing plugin' } : {}),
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
      if (id === 'standard') {
        return { agentPreset: 'standard', name: 'Standard', description: 'Built-in default', content: "- id: persona\n  name: '@deepseek-ai/dsh-persona'\n" }
      }
      if (registered.has(id)) {
        const definition = registered.get(id)
        return { agentPreset: id, name: definition.name, description: definition.description, content: JSON.stringify(definition.plugins, null, 2) }
      }
      const error = new Error('agent preset not found')
      error.code = 'agent-preset/not-found'
      throw error
    },
  }
}
const registry = makeRegistry()
const ctx = {
  effect(factory) { factory(); return () => {} },
  inject(names, callback) {
    const scope = {
      effect(factory) { return factory() },
      commands: { register() { return () => {} } },
      systemPrompt: { section() { return () => {} }, getSectionOrder() { return 0 }, suppressRuntimeContext() {} },
    }
    callback(scope)
    return () => {}
  },
  get(name) { return name === 'agentPresets' ? registry : undefined },
  webServer: { register(route) { routes.set(route.path, route); return () => {} } },
}
feature.register(ctx)

const route = routes.get('/api/dsh-qols/studio/agents')
if (route === undefined) throw new Error('the agents route was not registered')
if (route.kind !== 'exact') throw new Error('the agents route must be exact')

async function call(method, { body, url } = {}) {
  const state = { status: 0, headers: null, body: null }
  const res = {
    writeHead(status, headers) { state.status = status; state.headers = headers },
    end(payload) { state.body = payload ?? null },
  }
  const handlers = new Map()
  const req = {
    method,
    url: url ?? '/api/dsh-qols/studio/agents',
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

async function json(method, options) {
  const result = await call(method, options)
  return { ...result, payload: result.body === null ? null : JSON.parse(result.body) }
}

// --- baseline roster ---------------------------------------------------------
const list = await json('GET')
if (list.status !== 200) throw new Error('GET status ' + list.status)
if (list.payload.available !== true) throw new Error('the preset service must be reported as available')
if (list.payload.defaultId !== 'standard') throw new Error('the default preset must be reported')
if (list.payload.presets.length !== 2) throw new Error('both presets must be listed')
const standard = list.payload.presets.find((row) => row.id === 'standard')
const broken = list.payload.presets.find((row) => row.id === 'broken-one')
if (standard.isDefault !== true) throw new Error('the default preset must be flagged')
if (broken.isDefault !== false) throw new Error('a non-default preset must not be flagged')
if (!broken.broken.includes('xyz')) throw new Error('the loading diagnostic must be passed through')
if (list.payload.patch.active !== 'desktop') throw new Error('the payload must name the active profile')
if (!Array.isArray(list.payload.managed) || list.payload.managed.length !== 0) throw new Error('no managed agents exist yet')
if (!Array.isArray(list.payload.catalog) || list.payload.catalog.length !== 9) throw new Error('the capability catalog must list all nine capabilities')
if (!list.payload.catalog.every((entry) => Array.isArray(entry.packages) && entry.packages.length > 0)) throw new Error('every capability must name its packages')
if (!Array.isArray(list.payload.templates) || list.payload.templates.length !== 6) throw new Error('the expert templates must be included in the agents payload')
const templateIds = list.payload.templates.map((template) => template.id)
for (const expected of ['architect', 'devops', 'qa', 'code-reviewer', 'security', 'tech-writer']) {
  if (!templateIds.includes(expected)) throw new Error('missing expert template: ' + expected)
}
for (const template of list.payload.templates) {
  if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(template.id)) throw new Error('template id is not kebab-case: ' + template.id)
  if (typeof template.name !== 'string' || template.name === '') throw new Error('template needs a name: ' + template.id)
  if (typeof template.description !== 'string' || template.description === '') throw new Error('template needs a description: ' + template.id)
  if (typeof template.persona !== 'string' || template.persona.length < 80) throw new Error('template needs substantive persona instructions: ' + template.id)
  if (!Number.isInteger(template.order)) throw new Error('template needs a numeric order: ' + template.id)
  if (!Array.isArray(template.caps) || template.caps.length === 0) throw new Error('template needs capabilities: ' + template.id)
  const knownCaps = new Set(list.payload.catalog.map((entry) => entry.key))
  if (!template.caps.every((key) => knownCaps.has(key))) throw new Error('template uses an unknown capability: ' + template.id)
}

const document = await json('GET', { url: '/api/dsh-qols/studio/agents?preset=standard' })
if (document.status !== 200) throw new Error('composition GET status ' + document.status)
if (!document.payload.preset.content.includes('persona')) throw new Error('the composition YAML must be returned')

const absent = await json('GET', { url: '/api/dsh-qols/studio/agents?preset=absent' })
if (absent.status !== 404) throw new Error('an unknown preset must be 404, got ' + absent.status)

// --- create: persona + capabilities register live ----------------------------
const made = await json('POST', {
  body: JSON.stringify({
    id: 'reviewer',
    name: 'Reviewer',
    description: 'Reviews code',
    order: 7,
    persona: 'You are a meticulous reviewer.',
    caps: ['fs', 'search'],
    extra: [],
  }),
})
if (made.status !== 200 || made.payload.ok !== true) throw new Error('POST did not create the agent: ' + made.body)
if (made.payload.agent.id !== 'reviewer') throw new Error('the stored agent id is wrong')
if (made.payload.registration.state !== 'registered') throw new Error('the agent must register live: ' + JSON.stringify(made.payload.registration))
const definition = registry.registered.get('reviewer')
if (definition === undefined) throw new Error('the registry did not receive the definition')
if (definition.plugins[0].name !== '@deepseek-ai/dsh-persona') throw new Error('persona must be the first row')
if (definition.plugins[0].config.prefix !== 'You are a meticulous reviewer.') throw new Error('persona prose must become the prefix')
if (!definition.plugins.some((row) => row.name === '@deepseek-ai/dsh-tool-fs')) throw new Error('the fs capability must mount tool-fs')
const searchRow = definition.plugins.find((row) => row.name === '@deepseek-ai/dsh-tool-fs-search')
if (searchRow === undefined) throw new Error('the search capability must mount tool-fs-search')
if (searchRow.config?.sampleOverCapGlobResults !== false) throw new Error('tool-fs-search requires config.sampleOverCapGlobResults')

// Required config keys of the capability plugins (DSH 0.4.0-rc.1 schemas).
const todoRows = capabilityEntries('todo', 'linux')
if (todoRows[0]?.config?.allowParallelInProgress !== true) throw new Error('tool-todo requires config.allowParallelInProgress')
const webRows = capabilityEntries('web', 'linux')
if (webRows[0]?.config?.fetch !== true) throw new Error('tool-web must keep fetch enabled')
const instructionRows = capabilityEntries('instructions', 'linux')
if (instructionRows[0]?.config?.maxBytes !== 65536) throw new Error('agent-instructions requires config.maxBytes')
const searchRows = capabilityEntries('search', 'linux')
if (searchRows[0]?.config?.sampleOverCapGlobResults !== false) throw new Error('tool-fs-search requires sampleOverCapGlobResults on every platform')
if (definition.plugins.some((row) => row.name === '@deepseek-ai/dsh-tool-pwsh' || row.name === '@deepseek-ai/dsh-tool-bash')) throw new Error('an unchecked capability must not mount')
if (definition.order !== 7) throw new Error('order must reach the definition')
const studioDir = join(home, 'storages', 'qols', 'studio')
const diskStore = new UserAgentStore({ dir: studioDir })
const onDisk = diskStore.read()
if (onDisk.length !== 1 || onDisk[0].id !== 'reviewer') throw new Error('the agent must persist in agents.json')
if (typeof onDisk[0].createdAt !== 'string' || onDisk[0].createdAt === '') throw new Error('the store must stamp createdAt')

const afterCreate = await json('GET')
if (afterCreate.payload.presets.length !== 3) throw new Error('the created agent must appear in the roster')
if (!afterCreate.payload.presets.some((row) => row.id === 'reviewer')) throw new Error('the roster must include the managed agent')
const managedRow = afterCreate.payload.managed.find((agent) => agent.id === 'reviewer')
if (managedRow === undefined || managedRow.registration.state !== 'registered') throw new Error('GET must report managed agents with registration state')
if (managedRow.persona !== 'You are a meticulous reviewer.') throw new Error('GET must return the stored persona')

// --- update: re-register replaces the definition ------------------------------
const updated = await json('POST', {
  body: JSON.stringify({ id: 'reviewer', persona: 'Updated persona.', caps: ['fs', 'search', 'web'] }),
})
if (updated.status !== 200) throw new Error('update POST status ' + updated.status)
const updatedDefinition = registry.registered.get('reviewer')
if (updatedDefinition.plugins[0].config.prefix !== 'Updated persona.') throw new Error('the update must replace the persona')
if (!updatedDefinition.plugins.some((row) => row.name === '@deepseek-ai/dsh-tool-web')) throw new Error('the update must mount the new capability')
if (registry.registered.size !== 1) throw new Error('the update must not leave a duplicate registration')
if (diskStore.read()[0].name !== '') throw new Error('an omitted field resets to empty on update (full-replace semantics)')

// --- validation ---------------------------------------------------------------
const collision = await json('POST', { body: JSON.stringify({ id: 'standard', persona: 'x' }) })
if (collision.status !== 400 || collision.payload.code !== 'INVALID') throw new Error('a shipped preset id must be rejected')
if (!collision.payload.problems.some((problem) => problem.includes('already used'))) throw new Error('the collision problem must be named')

const rejected = await json('POST', {
  body: JSON.stringify({ id: 'Bad Name', caps: ['nope'], extra: ['bad pkg!'], persona: 'x'.repeat(20001) }),
})
if (rejected.status !== 400 || rejected.payload.code !== 'INVALID') throw new Error('invalid input must be 400 INVALID')
if (!Array.isArray(rejected.payload.problems) || rejected.payload.problems.length < 3) throw new Error('the 400 body must list every problem')

const extraCollision = await json('POST', {
  body: JSON.stringify({ id: 'collide', caps: ['fs'], extra: ['@deepseek-ai/dsh-tool-fs'] }),
})
if (extraCollision.status !== 400) throw new Error('an extra package covered by a capability must be rejected')
if (!extraCollision.payload.problems.some((problem) => problem.includes('already covered'))) throw new Error('the capability collision must be named')

// --- composition of a managed agent -------------------------------------------
const managedDoc = await json('GET', { url: '/api/dsh-qols/studio/agents?preset=reviewer' })
if (managedDoc.status !== 200) throw new Error('managed composition GET status ' + managedDoc.status)
if (!managedDoc.payload.preset.content.includes('Updated persona.')) throw new Error('the managed composition must reflect the update')

// --- load-time registration from disk (simulated restart) ----------------------
const registry2 = makeRegistry()
const runtime2 = new UserAgentRuntime({ store: new UserAgentStore({ dir: studioDir }), getRegistry: () => registry2, log() {} })
await runtime2.sync()
if (!registry2.registered.has('reviewer')) throw new Error('stored agents must re-register on load')
await runtime2.disposeAll()
if (registry2.registered.has('reviewer')) throw new Error('disposeAll must unregister everything')

// --- a preset that activates broken is reported failed and not left live ------
const brokenDir = mkdtempSync(join(tmpdir(), 'qols-agents-broken-'))
const brokenRegistry = makeRegistry(['fragile'])
const brokenRuntime = new UserAgentRuntime({ store: new UserAgentStore({ dir: brokenDir }), getRegistry: () => brokenRegistry, log() {} })
await brokenRuntime.apply({ id: 'fragile', name: 'Fragile', description: '', order: null, persona: 'You are fragile.', caps: ['fs'], extra: [], createdAt: '', updatedAt: '' })
const brokenStatus = brokenRuntime.status('fragile')
if (brokenStatus.state !== 'failed' || !brokenStatus.error.includes('activation failed')) throw new Error('a broken preset must be reported failed with the registry diagnostic: ' + JSON.stringify(brokenStatus))
if (brokenRegistry.registered.has('fragile')) throw new Error('a broken preset must be disposed, not left registered')
await brokenRuntime.disposeAll()
if (brokenRuntime.status('fragile').state !== 'unregistered') throw new Error('disposeAll must clear failed statuses')

// --- delete ---------------------------------------------------------------------
const deleted = await json('DELETE', { url: '/api/dsh-qols/studio/agents?id=reviewer' })
if (deleted.status !== 200 || deleted.payload.deleted.id !== 'reviewer') throw new Error('DELETE did not remove the agent: ' + deleted.body)
if (registry.registered.has('reviewer')) throw new Error('DELETE must unregister the agent')
const afterDelete = await json('GET')
if (afterDelete.payload.managed.length !== 0) throw new Error('the store must be empty after delete')
if (afterDelete.payload.presets.some((row) => row.id === 'reviewer')) throw new Error('the roster must lose the deleted agent')

const gone = await json('DELETE', { url: '/api/dsh-qols/studio/agents?id=reviewer' })
if (gone.status !== 404) throw new Error('deleting a missing agent must be 404, got ' + gone.status)
const shipped = await json('DELETE', { url: '/api/dsh-qols/studio/agents?id=standard' })
if (shipped.status !== 404) throw new Error('a shipped preset must not be deletable, got ' + shipped.status)
const noId = await json('DELETE')
if (noId.status !== 400) throw new Error('DELETE without id must be 400, got ' + noId.status)

const put = await json('PUT')
if (put.status !== 405 || put.headers.allow !== 'GET, POST, DELETE') throw new Error('unsupported methods must be 405 with allow')

// --- corrupt store quarantine -----------------------------------------------------
const corruptDir = mkdtempSync(join(tmpdir(), 'qols-agents-corrupt-'))
writeFileSync(join(corruptDir, 'agents.json'), '{corrupt', 'utf8')
const corruptStore = new UserAgentStore({ dir: corruptDir })
if (corruptStore.read().length !== 0) throw new Error('a corrupt store must read as empty')
if (!readdirSync(corruptDir).some((name) => name.startsWith('agents.json.corrupt-'))) throw new Error('the corrupt file must be quarantined, not overwritten')

// The studio writes its own storage; it must not touch the profile patch.
if (readFileSync(patchFile, 'utf8') !== patchText) throw new Error('the profile patch was modified')

console.log('QOLS AGENTS TESTS PASSED')
console.log('- presets, default flag and loading diagnostics come from the harness registry')
console.log('- POST creates/updates a managed agent: persona row + capability rows register live and persist')
console.log('- id collisions with shipped presets, unknown capabilities and package collisions are 400 INVALID')
console.log('- stored agents re-register on load and unregister on dispose/delete')
console.log('- DELETE removes only managed agents; missing ids are 404; PUT is 405')
console.log('- a corrupt agents.json is quarantined; the snippet export and profile detection still work')
console.log('- the profile patch sentinel is never rewritten')
