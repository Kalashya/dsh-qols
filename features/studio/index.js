/**
 * Studio: the extensions QoLs writes for DSH — `SKILL.md` bundles, slash
 * commands and always-apply rules.
 *
 * Five exact routes carry the surface:
 * - `/studio/skills` — `GET` lists both roots and every skill with its body,
 *   `POST` creates or updates one, `DELETE` removes one;
 * - `/studio/commands` — `GET` lists the stored commands and their registration
 *   state, `POST` creates or updates one, `DELETE` removes one;
 * - `/studio/rules` — `GET` lists rule files plus the exact prompt text they
 *   produce, `POST` creates or updates one, `DELETE` removes one;
* - `/studio/agents` — `GET` lists the agent presets DSH composed plus the
*   studio-managed agents and the capability catalog (and, with `?preset=<id>`,
*   one preset's YAML composition), `POST` creates or updates a managed agent
*   and registers it live via `agentPresets.register`, `DELETE` removes one.
*   Definitions live in the plugin's own storage; the profile is never written;
 * - `/studio/expert` — `GET`/`POST` read or set the personal expert attached to
 *   one session (`{ sessionId, agentId }`; `agentId: null` clears it). A binding
 *   makes that personal expert's instructions apply in the current chat on
 *   every turn through a dynamic `systemPrompt.context`, without opening a new
 *   chat or changing the session's DSH preset;
* - `/studio/instruction` — `GET` reads the global `AGENTS.md` at the DSH home,
 *   `POST` replaces it. That file is the one every session loads first, so it is
 *   edited in place rather than copied.
 *
 * The client never guesses a path: it sends the root id and the kebab-case name,
 * and the host resolves them under its own roots. A stored command is turned
 * into a real `ctx.commands` registration, so it appears in the composer's slash
 * list without a restart.
 *
 * Rules differ from commands: every enabled rule is its own system-prompt
 * section with a dynamic text callback, and saving, disabling or deleting a rule
 * re-syncs the registrations, so the change reaches the model on the next
 * assembly without a restart. The route reports the live mounted state.
 *
 * Failures are typed: `INVALID` (400), `NOT_FOUND` (404), `NO_ROOT` (409) — the
 * panel can show the reason without parsing English text.
 */

import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT_IDS, describeRoot, studioRoots } from './roots.js'
import { deleteSkill, listSkills, writeSkill } from './skills.js'
import { CommandStore } from './commands.js'
import { createCommandRuntime } from './command-runtime.js'
import { agentsSnapshot, presetDocument } from './agents.js'
import { AGENT_TEMPLATES, UserAgentRuntime, UserAgentStore, capabilityCatalog, invalidAgent, normalizeAgent } from './user-agents.js'
import { SessionExpertStore, createExpertContext, normalizeSessionId, resolveSessionExpert } from './session-experts.js'
import {
  RULES_ORDER,
  RULES_SECTION,
  deleteRule,
  listRules,
  renderRules,
  rulesRoots,
  rulesMountData,
  writeRule,
} from './rules.js'
import { json, messageOf, qolsStorage, query, readJsonBody } from '../util.js'
import { MAX_INSTRUCTION, readInstruction, writeInstruction } from './instruction.js'

const SKILLS_ROUTE = '/api/dsh-qols/studio/skills'
const COMMANDS_ROUTE = '/api/dsh-qols/studio/commands'
const RULES_ROUTE = '/api/dsh-qols/studio/rules'
const AGENTS_ROUTE = '/api/dsh-qols/studio/agents'
const EXPERT_ROUTE = '/api/dsh-qols/studio/expert'
const INSTRUCTION_ROUTE = '/api/dsh-qols/studio/instruction'
const METHODS = 'GET, POST, DELETE'
const EXPERT_METHODS = 'GET, POST'
const INSTRUCTION_METHODS = 'GET, POST'
const SHORT = 2000

const version = (() => {
  try {
    const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
    return typeof pkg.version === 'string' ? pkg.version : 'unknown'
  } catch {
    return 'unknown'
  }
})()

function log(message) {
  console.log(message)
}

function commandsDir() {
  return qolsStorage('studio')
}

/** Every root plus every skill, as one JSON snapshot. */
function skillsSnapshot() {
  const roots = studioRoots()
  const skills = listSkills(roots, log)
  /** @type {Record<string, number>} */
  const counts = {}
  for (const skill of skills) {
    counts[skill.source] = (counts[skill.source] ?? 0) + 1
  }
  return {
    ok: true,
    version,
    generatedAt: new Date().toISOString(),
    roots: ROOT_IDS.map((id) => {
      const root = roots[id]
      if (root === undefined) {
        return { id, dir: null, exists: false, skills: 0, available: false, writable: false, projectDir: null }
      }
      return { ...describeRoot(root, counts[id] ?? 0), available: true }
    }),
    skills,
  }
}

function statusOf(error) {
  const code = typeof error?.code === 'string' ? error.code : ''
  if (code === 'INVALID' || code === 'BODY_TOO_LARGE' || code === 'BODY_INVALID') return 400
  if (code === 'NOT_FOUND' || code === 'ENOENT') return 404
  if (code.endsWith('not-found')) return 404
  if (code === 'NO_ROOT' || code === 'NO_SERVICE' || code === 'EEXIST' || code === 'ENOTDIR') return 409
  const text = messageOf(error)
  if (text.includes('request body is not valid JSON') || text.includes('request body is too large')) return 400
  return 500
}

function fail(res, error) {
  const code = typeof error?.code === 'string' ? error.code : 'FAILED'
  const text = messageOf(error).slice(0, SHORT)
  if (statusOf(error) === 500) log(`[qols] studio failed: ${text}`)
  const payload = { ok: false, code, error: text }
  if (Array.isArray(error?.problems)) payload.problems = error.problems.slice(0, 10)
  json(res, statusOf(error), payload)
}

function skillsHandler(req, res) {
  return handle(req, res, async () => {
    if (req.method === 'GET') {
      json(res, 200, skillsSnapshot())
      return
    }
    if (req.method === 'POST') {
      const body = await readJsonBody(req)
      const saved = writeSkill(studioRoots(), body, log)
      json(res, 200, { ok: true, skill: saved })
      return
    }
    if (req.method === 'DELETE') {
      const source = query(req, 'source')
      const name = query(req, 'name')
      const removed = deleteSkill(studioRoots(), source, name, log)
      json(res, 200, { ok: true, deleted: { source, name, path: removed } })
      return
    }
    res.writeHead(405, { allow: METHODS })
    res.end()
  })
}

async function handle(req, res, run) {
  try {
    await run()
  } catch (error) {
    fail(res, error)
  }
}

function commandsSnapshot(store, runtime) {
  const commands = runtime.describe()
  return {
    ok: true,
    version,
    generatedAt: new Date().toISOString(),
    storage: store.file,
    commands,
    counts: {
      total: commands.length,
      registered: commands.filter((command) => command.registered === true).length,
    },
  }
}

function commandsHandler({ store, runtime }) {
  return (req, res) => handle(req, res, async () => {
    if (req.method === 'GET') {
      runtime.sync()
      json(res, 200, commandsSnapshot(store, runtime))
      return
    }
    if (req.method === 'POST') {
      const body = await readJsonBody(req)
      const saved = store.save(body)
      runtime.sync()
      json(res, 200, { ok: true, command: saved, commands: runtime.describe() })
      return
    }
    if (req.method === 'DELETE') {
      const name = query(req, 'name')
      const removed = store.delete(name)
      runtime.sync()
      json(res, 200, { ok: true, deleted: { name: removed } })
      return
    }
    res.writeHead(405, { allow: METHODS })
    res.end()
  })
}

/**
 * Keeps one dynamic system-prompt section per enabled rule. `sync()` rescans
 * (through the metadata cache), updates existing section text callbacks, adds
 * new sections and disposes removed ones; `attach()` wires it to a live
 * `systemPrompt` service and returns the cleanup for that effect.
 */
function createRulesMount(options) {
  const entries = new Map()
  let attached = null
  let data = { sections: [], text: '' }

  const status = () => {
    const sections = data.sections.map((section) => {
      const mounted = entries.has(section.name)
      return {
        name: section.name,
        rule: section.rule,
        source: section.source,
        order: section.order,
        bytes: section.bytes,
        mounted,
      }
    })
    const mountedSections = sections.filter((section) => section.mounted)
    return {
      sections,
      mountedCount: mountedSections.length,
      mountedBytes: mountedSections.reduce((sum, section) => sum + section.bytes, 0),
    }
  }

  const disposeEntry = (name, entry) => {
    entries.delete(name)
    try {
      if (typeof entry.dispose === 'function') entry.dispose()
    } catch (error) {
      log(`[qols] studio rule section ${name} dispose failed: ${messageOf(error)}`)
    }
  }

  const sync = () => {
    try {
      data = rulesMountData(rulesRoots(), {
        cacheFile: options.cacheFile,
        log,
      })
    } catch (error) {
      log(`[qols] studio rules unreadable: ${messageOf(error)}`)
      return status()
    }
    if (attached === null) return status()
    const wanted = new Map(data.sections.map((section) => [section.name, section]))
    for (const [name, entry] of [...entries.entries()]) {
      if (!wanted.has(name)) disposeEntry(name, entry)
    }
    for (const section of data.sections) {
      const existing = entries.get(section.name)
      if (existing !== undefined) {
        existing.state.text = section.text
        existing.state.bytes = section.bytes
        continue
      }
      const state = { text: section.text, bytes: section.bytes }
      try {
        // Dynamic callback: DSH calls it on every assembly, so edits apply
        // to the next model step without re-registering the section.
        const dispose = attached.section({
          name: section.name,
          order: section.order,
          interpolate: false,
          text: () => state.text,
        })
        entries.set(section.name, { dispose, state })
      } catch (error) {
        log(`[qols] studio rule section ${section.name} not registered: ${messageOf(error)}`)
      }
    }
    return status()
  }

  const attach = (systemPrompt) => {
    attached = systemPrompt
    sync()
    return () => {
      if (attached === systemPrompt) attached = null
      for (const [name, entry] of [...entries.entries()]) disposeEntry(name, entry)
    }
  }

  return { sync, attach, status }
}

/** Rules, their roots and the exact prompt text they produce right now. */
function rulesSnapshot(mount) {
  const roots = rulesRoots()
  const rules = listRules(roots, log)
  const preview = renderRules(rules)
  const counts = { project: 0, user: 0 }
  for (const rule of rules) {
    if (Object.hasOwn(counts, rule.source)) counts[rule.source] += 1
  }
  const describe = (root, id) => (root === null
    ? { id, dir: null, exists: false, rules: 0, available: false, projectDir: null }
    : {
      id,
      dir: root.dir,
      exists: existsSync(root.dir),
      rules: counts[id],
      available: true,
      ...(root.projectDir === undefined ? {} : { projectDir: root.projectDir }),
    })
  const previewBytes = Buffer.byteLength(preview, 'utf8')
  const mounted = mount.status()
  return {
    ok: true,
    version,
    generatedAt: new Date().toISOString(),
    roots: [describe(roots.project, 'project'), describe(roots.user, 'user')],
    rules,
    preview,
    section: {
      name: RULES_SECTION,
      order: RULES_ORDER,
      bytes: previewBytes,
      mountedBytes: mounted.mountedBytes,
      applied: mounted.mountedBytes > 0,
      count: mounted.sections.length,
      mountedCount: mounted.mountedCount,
    },
    sections: mounted.sections,
  }
}

function rulesHandler(mount) {
  return (req, res) => handle(req, res, async () => {
    if (req.method === 'GET') {
      mount.sync()
      json(res, 200, rulesSnapshot(mount))
      return
    }
    if (req.method === 'POST') {
      const body = await readJsonBody(req, Infinity)
      const saved = writeRule(rulesRoots(), body, log)
      mount.sync()
      json(res, 200, { ok: true, rule: saved })
      return
    }
    if (req.method === 'DELETE') {
      const source = query(req, 'source')
      const name = query(req, 'name')
      const removed = deleteRule(rulesRoots(), source, name, log)
      mount.sync()
      json(res, 200, { ok: true, deleted: { source, name, path: removed } })
      return
    }
    res.writeHead(405, { allow: METHODS })
    res.end()
  })
}

/** Agent presets: what DSH composed, plus live studio-managed agents. */
function agentsHandler(ctx, agentStore, agentRuntime, sessionStore) {
  const getRegistry = () => {
    try {
      return typeof ctx.get === 'function' ? ctx.get('agentPresets') ?? null : null
    } catch {
      return null
    }
  }
  return (req, res) => handle(req, res, async () => {
    if (req.method === 'GET') {
      const preset = query(req, 'preset')
      if (typeof preset === 'string' && preset !== '') {
        if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(preset) || preset.length > 80) {
          const error = new Error('preset must be a kebab-case id up to 80 characters')
          error.code = 'INVALID'
          throw error
        }
        const document = await presetDocument({ getRegistry, id: preset })
        json(res, 200, { ok: true, version, preset: document })
        return
      }
      const snapshot = await agentsSnapshot({ getRegistry, version })
      const managed = agentStore.read().map((agent) => ({ ...agent, registration: agentRuntime.status(agent.id) }))
      const session = query(req, 'session')
      const sessionExpert = typeof session === 'string' && session !== ''
        ? resolveSessionExpert(sessionStore, agentStore, session)
        : null
      json(res, 200, {
        ...snapshot,
        managed,
        sessionExpert,
        catalog: capabilityCatalog(),
        templates: AGENT_TEMPLATES.map((template) => ({ ...template, caps: [...template.caps] })),
      })
      return
    }
    if (req.method === 'POST') {
      const body = await readJsonBody(req)
      const agent = normalizeAgent(body)
      const isNew = agentStore.get(agent.id) === null
      if (isNew) {
        const registry = getRegistry()
        if (registry !== null && typeof registry.list === 'function') {
          const rows = await registry.list()
          if ((Array.isArray(rows) ? rows : []).some((row) => row?.id === agent.id)) {
            throw invalidAgent([`id '${agent.id}' is already used by another preset`])
          }
        }
      }
      const saved = agentStore.save(agent)
      await agentRuntime.apply(saved)
      json(res, 200, { ok: true, agent: saved, registration: agentRuntime.status(saved.id) })
      return
    }
    if (req.method === 'DELETE') {
      const id = query(req, 'id')
      if (typeof id !== 'string' || id.trim() === '') throw invalidAgent(['id is required'])
      const cleanId = id.trim()
      if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(cleanId) || cleanId.length > 80) {
        throw invalidAgent(['id must be a kebab-case id up to 80 characters'])
      }
      await agentRuntime.remove(cleanId)
      const removed = agentStore.delete(cleanId)
      try {
        sessionStore.clearAgent(cleanId)
      } catch (error) {
        log(`[qols] studio expert bindings cleanup failed: ${messageOf(error)}`)
      }
      json(res, 200, { ok: true, deleted: { id: removed.id } })
      return
    }
    res.writeHead(405, { allow: METHODS })
    res.end()
  })
}

/** The global instruction file: read on every request, written atomically. */
/** Personal expert of one session: stored, never a new DSH preset or chat. */
function expertHandler(agentStore, sessionStore) {
  return (req, res) => handle(req, res, async () => {
    if (req.method === 'GET') {
      const sessionId = normalizeSessionId(query(req, 'session'))
      json(res, 200, { ok: true, sessionId, expert: resolveSessionExpert(sessionStore, agentStore, sessionId) })
      return
    }
    if (req.method === 'POST') {
      const body = await readJsonBody(req)
      const sessionId = normalizeSessionId(body.sessionId)
      const agentId = body.agentId
      if (agentId === null || agentId === undefined || agentId === '') {
        sessionStore.clear(sessionId)
        json(res, 200, { ok: true, sessionId, expert: null, cleared: true })
        return
      }
      if (typeof agentId !== 'string') {
        const error = new Error('agentId must be a personal expert id or null')
        error.code = 'INVALID'
        throw error
      }
      const id = agentId.trim()
      const agent = agentStore.get(id)
      if (agent === null) {
        const error = new Error(`personal expert not found: ${id}`)
        error.code = 'NOT_FOUND'
        throw error
      }
      sessionStore.set(sessionId, agent.id)
      json(res, 200, { ok: true, sessionId, expert: { id: agent.id, name: agent.name, description: agent.description } })
      return
    }
    res.writeHead(405, { allow: EXPERT_METHODS })
    res.end()
  })
}

function instructionHandler(req, res) {
  return handle(req, res, async () => {
    if (req.method === 'GET') {
      json(res, 200, await readInstruction())
      return
    }
    if (req.method === 'POST') {
      const body = await readJsonBody(req, MAX_INSTRUCTION + 16 * 1024)
      if (body === null || typeof body !== 'object' || typeof body.text !== 'string') {
        const error = new Error('instructions must be sent as { text: string }')
        error.code = 'INVALID'
        throw error
      }
      json(res, 200, await writeInstruction(body.text))
      return
    }
    res.writeHead(405, { allow: INSTRUCTION_METHODS })
    res.end()
  })
}

export const feature = {
  id: 'studio',
  register(ctx) {
    const store = new CommandStore({ dir: commandsDir(), log })
    const runtime = createCommandRuntime({
      store,
      log,
      getRules: () => listRules(rulesRoots(), log),
    })
    try {
      ctx.effect(() => {
        runtime.attach(ctx)
      }, 'qols: studio commands')
    } catch (error) {
      log(`[qols] studio commands not wired: ${messageOf(error)}`)
    }
    const agentStore = new UserAgentStore({ dir: commandsDir(), log })
    const sessionStore = new SessionExpertStore({ dir: commandsDir(), log })
    const agentRuntime = new UserAgentRuntime({
      store: agentStore,
      getRegistry: () => {
        try {
          return typeof ctx.get === 'function' ? ctx.get('agentPresets') ?? null : null
        } catch {
          return null
        }
      },
      log,
    })
    try {
      ctx.effect(() => ctx.inject(['agentPresets'], (scope) => scope.effect(() => {
        agentRuntime.sync().catch((error) => log(`[qols] studio user agents sync failed: ${messageOf(error)}`))
        return () => {
          agentRuntime.disposeAll().catch((error) => log(`[qols] studio user agents dispose failed: ${messageOf(error)}`))
        }
      }, 'qols: studio user agents')), 'qols: studio user agents wiring')
    } catch (error) {
      log(`[qols] studio user agents not wired: ${messageOf(error)}`)
    }
    const rulesMount = createRulesMount({
      cacheFile: join(commandsDir(), 'rules-cache.json'),
    })
    try {
      ctx.effect(() => ctx.webServer.register({
        kind: 'exact',
        path: SKILLS_ROUTE,
        handler: skillsHandler,
      }), 'qols: studio skills')
    } catch (error) {
      log(`[qols] could not register ${SKILLS_ROUTE}: ${messageOf(error)}`)
      throw error
    }
    try {
      ctx.effect(() => ctx.webServer.register({
        kind: 'exact',
        path: COMMANDS_ROUTE,
        handler: commandsHandler({ store, runtime }),
      }), 'qols: studio commands route')
    } catch (error) {
      log(`[qols] could not register ${COMMANDS_ROUTE}: ${messageOf(error)}`)
      throw error
    }
    try {
      ctx.effect(() => ctx.webServer.register({
        kind: 'exact',
        path: RULES_ROUTE,
        handler: rulesHandler(rulesMount),
      }), 'qols: studio rules')
    } catch (error) {
      log(`[qols] could not register ${RULES_ROUTE}: ${messageOf(error)}`)
      throw error
    }
    try {
      ctx.effect(() => ctx.webServer.register({
        kind: 'exact',
        path: AGENTS_ROUTE,
        handler: agentsHandler(ctx, agentStore, agentRuntime, sessionStore),
      }), 'qols: studio agents')
    } catch (error) {
      log(`[qols] could not register ${AGENTS_ROUTE}: ${messageOf(error)}`)
      throw error
    }
    try {
      ctx.effect(() => ctx.webServer.register({
        kind: 'exact',
        path: EXPERT_ROUTE,
        handler: expertHandler(agentStore, sessionStore),
      }), 'qols: studio expert')
    } catch (error) {
      log(`[qols] could not register ${EXPERT_ROUTE}: ${messageOf(error)}`)
      throw error
    }
    try {
      ctx.effect(() => ctx.webServer.register({
        kind: 'exact',
        path: INSTRUCTION_ROUTE,
        handler: instructionHandler,
      }), 'qols: studio instruction')
    } catch (error) {
      log(`[qols] could not register ${INSTRUCTION_ROUTE}: ${messageOf(error)}`)
      throw error
    }
    rulesMount.sync()
    try {
      ctx.inject(['systemPrompt'], (scope) => {
        scope.effect(() => {
          const detachRules = rulesMount.attach(scope.systemPrompt)
          let detachExpert = null
          if (typeof scope.systemPrompt.context === 'function') {
            try {
              detachExpert = scope.systemPrompt.context(createExpertContext({ store: sessionStore, agentStore, log }))
            } catch (error) {
              log(`[qols] studio expert context not registered: ${messageOf(error)}`)
            }
          }
          return () => {
            try {
              if (typeof detachExpert === 'function') detachExpert()
            } catch (error) {
              log(`[qols] studio expert context dispose failed: ${messageOf(error)}`)
            }
            detachRules()
          }
        }, 'qols: studio prompt context')
      })
      const mounted = rulesMount.status()
      if (mounted.sections.length > 0) {
        log(`[qols] studio rules: ${mounted.mountedCount}/${mounted.sections.length} section(s), ${mounted.mountedBytes} bytes in the system prompt`)
      }
    } catch (error) {
      log(`[qols] studio prompt contributions not mounted: ${messageOf(error)}`)
    }
  },
}
