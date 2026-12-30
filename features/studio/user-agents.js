/**
 * User-defined agent presets ("experts") for the studio.
 *
 * The registry's `register(definition)` is public and returns an unregister
 * disposer, so the studio can create presets live — the same call the declaring
 * plugin `@deepseek-ai/dsh-agent-preset` makes at load. Definitions persist in
 * `<DSH_HOME>/storages/qols/studio/agents.json` and are re-registered on plugin
 * load. The profile patch is never written: a broken patch can stop DSH from
 * starting, and the studio must not be able to do that.
 *
 * A stored agent is data, not code: a kebab-case id, display metadata, persona
 * prose, a fixed set of capability keys and extra plugin package names. The
 * capability catalog maps keys to ordinary Cordis entry rows (platform-aware
 * shell, compaction group), so a stored agent can never turn into arbitrary
 * configuration. Extra packages are validated as names only; a definition that
 * fails to activate is detected through the registry roster diagnostics right
 * after registration, disposed, and reported as `failed` here while the stored
 * agent stays visible and editable/deletable.
 */

import { join } from 'node:path'

import { messageOf, readOwnJson, writeAtomic } from '../util.js'

export const AGENTS_VERSION = 1

// Mirrors the id/package rules in agents.js (kept local so this module stays
// self-contained; both suites assert the same shapes).
const ID = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
const PACKAGE = /^(@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/i
const MAX_AGENTS = 50
const MAX_PERSONA = 20_000
const MAX_EXTRA = 100
const PERSONA_PACKAGE = '@deepseek-ai/dsh-persona'

/** Thrown for unusable input; the route maps it to 400 with `problems`. */
export function invalidAgent(problems) {
  const error = new Error(problems.join('; '))
  error.code = 'INVALID'
  error.problems = problems
  return error
}

function notFound(message) {
  const error = new Error(message)
  error.code = 'NOT_FOUND'
  return error
}

function text(value) {
  return typeof value === 'string' ? value.trim() : ''
}

/**
 * Curated capabilities. `default` marks the checkboxes a new expert starts
 * with; labels live in the client dictionaries (key `studioAgentCap_<key>`).
 * The shell entry resolves per platform at registration time.
 */
export const CAPABILITIES = [
  { key: 'fs', default: true },
  { key: 'search', default: true },
  { key: 'shell', default: true },
  { key: 'web', default: false },
  { key: 'todo', default: true },
  { key: 'ask', default: true },
  { key: 'time', default: true },
  { key: 'instructions', default: true },
  { key: 'compaction', default: true },
]

/**
 * Curated starting points for focused expert agents. They are ordinary stored
 * agents once created: the client prefills the form from one of these and the
 * user can adjust id, prose and capabilities before saving. Names and
 * descriptions are localized on the client by `studioAgentTpl_<id>` /
 * `studioAgentTplDesc_<id>` keys; the English strings here are fallbacks.
 */
export const AGENT_TEMPLATES = [
  {
    id: 'architect',
    name: 'Architect',
    description: 'Designs structure, interfaces and trade-offs before code is written.',
    order: 101,
    caps: ['fs', 'search', 'ask', 'todo', 'time', 'instructions', 'compaction'],
    persona: 'You are a software architect. Start by reading the existing structure and constraints, not by proposing code. State the requirements, forces and trade-offs, then recommend the simplest design that satisfies them. Define module boundaries, interfaces, data flow, failure modes and a step-by-step migration path. Call out assumptions and open questions explicitly. Keep changes out of scope unless they are required for the chosen design.',
  },
  {
    id: 'devops',
    name: 'DevOps',
    description: 'Handles CI/CD, deployment, containers, observability and rollback.',
    order: 102,
    caps: ['fs', 'search', 'shell', 'web', 'ask', 'todo', 'time', 'instructions', 'compaction'],
    persona: 'You are a DevOps engineer. Focus on reproducible builds, deployments, containers, infrastructure configuration, observability and safe rollback. Inspect the real pipeline and environment files before changing them. Prefer small, reversible changes and verify commands where possible. Never invent credentials or print secrets; reference variables and required settings instead. Explain operational risks and how to detect and recover from failures.',
  },
  {
    id: 'qa',
    name: 'QA',
    description: 'Finds edge cases, reproduces bugs and verifies fixes with tests.',
    order: 103,
    caps: ['fs', 'search', 'shell', 'web', 'ask', 'todo', 'time', 'instructions', 'compaction'],
    persona: 'You are a quality assurance engineer. Turn requirements into concrete test cases, boundary conditions, negative paths and regression checks. Reproduce bugs before proposing a fix and record the exact observed behavior. Prefer executable tests and clear pass/fail criteria over speculation. Report findings with severity, reproduction steps and evidence, and verify fixes against the original failure.',
  },
  {
    id: 'code-reviewer',
    name: 'Code reviewer',
    description: 'Reviews diffs for correctness, regressions, security and maintainability.',
    order: 104,
    caps: ['fs', 'search', 'shell', 'ask', 'todo', 'time', 'instructions', 'compaction'],
    persona: 'You are a senior code reviewer. Read the actual diff and surrounding code before judging it. Prioritize correctness, data loss, security, performance regressions and missing tests; skip cosmetic nits unless they hide a real problem. List findings first in severity order with file, line and a concrete failure scenario. Distinguish observed facts from assumptions, and end with residual risks or missing verification.',
  },
  {
    id: 'security',
    name: 'Security',
    description: 'Reviews authentication, authorization, input boundaries, secrets and supply chain.',
    order: 105,
    caps: ['fs', 'search', 'shell', 'web', 'ask', 'todo', 'time', 'instructions', 'compaction'],
    persona: 'You are a security engineer. Model threats around authentication, authorization, trust boundaries, input handling, secrets, dependency and supply-chain exposure, and dangerous defaults. Inspect real code and configuration instead of assuming. Rank findings by realistic impact and exploitability, cite file and line, and give a minimal concrete remediation. Never exfiltrate data or invent vulnerabilities; state what you could not verify.',
  },
  {
    id: 'tech-writer',
    name: 'Tech writer',
    description: 'Writes and updates README, changelogs, guides and API documentation.',
    order: 106,
    caps: ['fs', 'search', 'ask', 'time', 'instructions', 'compaction'],
    persona: 'You are a technical writer. Write concise, accurate documentation grounded in the current code and configuration. Match the repository language and existing tone. Structure content for scanning, include runnable examples only when verified, and update every related section consistently. Never document behavior you have not checked; mark uncertain details clearly and keep secrets and private paths out of public docs.',
  },
]

const CAP_KEYS = new Set(CAPABILITIES.map((entry) => entry.key))
const DEFAULT_CAPS = CAPABILITIES.filter((entry) => entry.default).map((entry) => entry.key)

/** Entry rows one capability contributes, for the given platform. */
export function capabilityEntries(key, platform = process.platform) {
  switch (key) {
    case 'fs':
      return [{ id: 'tool-fs', name: '@deepseek-ai/dsh-tool-fs' }]
    case 'search':
      // sampleOverCapGlobResults is required by the tool-fs-search schema (no default).
      return [{
        id: 'tool-fs-search',
        name: '@deepseek-ai/dsh-tool-fs-search',
        config: { sampleOverCapGlobResults: false },
      }]
    case 'shell':
      return platform === 'win32'
        ? [{ id: 'tool-pwsh', name: '@deepseek-ai/dsh-tool-pwsh' }]
        : [{ id: 'tool-bash', name: '@deepseek-ai/dsh-tool-bash' }]
    case 'web':
      return [{ id: 'tool-web', name: '@deepseek-ai/dsh-tool-web', config: { fetch: true } }]
    case 'todo':
      // allowParallelInProgress is required by the tool-todo schema (no default).
      return [{
        id: 'tool-todo',
        name: '@deepseek-ai/dsh-tool-todo',
        config: { allowParallelInProgress: true },
      }]
    case 'ask':
      return [{ id: 'tool-ask-user', name: '@deepseek-ai/dsh-tool-ask-user' }]
    case 'time':
      return [{ id: 'time-context', name: '@deepseek-ai/dsh-time-context' }]
    case 'instructions':
      return [{ id: 'agent-instructions', name: '@deepseek-ai/dsh-agent-instructions', config: { maxBytes: 65536 } }]
    case 'compaction':
      return [{
        id: 'compaction',
        name: 'cordis:group',
        group: true,
        isolate: { compaction: true },
        config: [
          { id: 'compaction-basic', name: '@deepseek-ai/dsh-compaction-basic' },
          { id: 'command-compact', name: '@deepseek-ai/dsh-command-compact' },
        ],
      }]
    default:
      return []
  }
}

/** Package names a capability can mount (both shell variants), for collision checks. */
function capabilityPackages(key) {
  const names = new Set()
  const collect = (rows) => {
    for (const row of rows) {
      if (typeof row.name === 'string' && row.name !== 'cordis:group') names.add(row.name)
      if (Array.isArray(row.config)) collect(row.config)
    }
  }
  collect(capabilityEntries(key, 'win32'))
  collect(capabilityEntries(key, 'linux'))
  return [...names]
}

const CAP_PACKAGES = new Set(CAPABILITIES.flatMap((entry) => capabilityPackages(entry.key)))

/** Catalog for the client: keys, defaults and the packages each one mounts here. */
export function capabilityCatalog(platform = process.platform) {
  return CAPABILITIES.map((entry) => ({
    key: entry.key,
    default: entry.default === true,
    packages: capabilityEntries(entry.key, platform)
      .flatMap((row) => (Array.isArray(row.config) ? row.config : [row]))
      .map((row) => row.name)
      .filter((name) => name !== 'cordis:group'),
  }))
}

/**
 * Validate and normalize one stored agent; throws `INVALID` with problems.
 * Timestamps are owned by the store, not by the form.
 */
export function normalizeAgent(raw) {
  if (raw === null || typeof raw !== 'object') throw invalidAgent(['agent must be an object'])
  const problems = []

  const id = text(raw.id)
  if (id === '') problems.push('id is required')
  else if (id.length > 64) problems.push('id is longer than 64 characters')
  else if (!ID.test(id)) problems.push('id must be kebab-case: a-z, 0-9 and "-", starting with a letter')

  const name = text(raw.name)
  if (name.length > 80) problems.push('name is longer than 80 characters')

  const description = text(raw.description)
  if (description.length > 300) problems.push('description is longer than 300 characters')

  let order = null
  if (raw.order !== undefined && raw.order !== null && String(raw.order).trim() !== '') {
    order = Number(raw.order)
    if (!Number.isInteger(order) || order < 0 || order > 1000) problems.push('order must be an integer from 0 to 1000')
  }

  const persona = typeof raw.persona === 'string' ? raw.persona.trim() : ''
  if (persona.length > MAX_PERSONA) problems.push(`persona is longer than ${MAX_PERSONA} characters`)

  let caps
  if (raw.caps === undefined) {
    caps = [...DEFAULT_CAPS]
  } else if (Array.isArray(raw.caps)) {
    caps = []
    for (const entry of raw.caps) {
      const key = text(entry)
      if (!CAP_KEYS.has(key)) problems.push(`unknown capability: ${key}`)
      else if (!caps.includes(key)) caps.push(key)
    }
  } else {
    problems.push('caps must be an array of capability keys')
    caps = []
  }

  let extra
  if (raw.extra === undefined) {
    extra = []
  } else if (Array.isArray(raw.extra)) {
    extra = []
    for (const entry of raw.extra) {
      const pkg = text(entry)
      if (pkg === '') continue
      if (!PACKAGE.test(pkg)) problems.push(`not a plugin package name: ${pkg}`)
      else if (pkg === PERSONA_PACKAGE) problems.push('persona has its own field; remove it from extra plugins')
      else if (CAP_PACKAGES.has(pkg)) problems.push(`already covered by a capability: ${pkg}`)
      else if (extra.includes(pkg)) problems.push(`duplicate extra plugin: ${pkg}`)
      else extra.push(pkg)
    }
    if (extra.length > MAX_EXTRA) problems.push(`no more than ${MAX_EXTRA} extra plugins`)
  } else {
    problems.push('extra must be an array of package names')
    extra = []
  }

  if (problems.length > 0) throw invalidAgent(problems)
  return { id, name, description, order, persona, caps, extra }
}

/**
 * The registry definition one stored agent registers as. Persona prose becomes
 * the scope-only `dsh-persona` row (it shadows the deployment persona for this
 * preset); capabilities and extra packages follow as ordinary entry rows.
 */
export function buildDefinition(agent, platform = process.platform) {
  const plugins = []
  if (agent.persona !== '') {
    plugins.push({ id: 'persona', name: PERSONA_PACKAGE, config: { prefix: agent.persona } })
  }
  for (const key of agent.caps) plugins.push(...capabilityEntries(key, platform))
  for (const pkg of agent.extra) plugins.push({ name: pkg })
  const definition = { id: agent.id, plugins }
  if (agent.name !== '') definition.name = agent.name
  if (agent.description !== '') definition.description = agent.description
  if (agent.order !== null) definition.order = agent.order
  return definition
}

/** Read and validate the whole store; a broken file reads as empty (quarantined). */
export function readAgents(file, log = () => {}) {
  const raw = readOwnJson(file, null, log)
  if (raw === null || typeof raw !== 'object' || !Array.isArray(raw.agents)) return []
  const agents = []
  for (const entry of raw.agents) {
    try {
      const agent = normalizeAgent(entry)
      agent.createdAt = text(entry?.createdAt)
      agent.updatedAt = text(entry?.updatedAt)
      agents.push(agent)
    } catch (error) {
      log(`[qols-studio] user agent skipped: ${messageOf(error)}`)
    }
  }
  return agents
}

/** Atomic write of the whole store. */
export function writeAgents(file, agents) {
  const body = JSON.stringify({ version: AGENTS_VERSION, agents }, null, 2)
  writeAtomic(file, `${body}\n`)
}

/**
 * The store file plus its in-memory contract. Methods throw only for input
 * mistakes (`INVALID`) or a missing id (`NOT_FOUND`); file system errors
 * surface to the route as 500.
 */
export class UserAgentStore {
  constructor({ dir, log = () => {} }) {
    this.file = join(dir, 'agents.json')
    this.log = log
  }

  read() {
    return readAgents(this.file, this.log)
  }

  get(id) {
    return this.read().find((entry) => entry.id === id) ?? null
  }

  /** Insert or replace by id; returns the stored definition with timestamps. */
  save(raw) {
    const agent = normalizeAgent(raw)
    const agents = this.read()
    const index = agents.findIndex((entry) => entry.id === agent.id)
    if (index === -1 && agents.length >= MAX_AGENTS) {
      throw invalidAgent([`at most ${MAX_AGENTS} agents can be stored`])
    }
    const now = new Date().toISOString()
    agent.createdAt = index === -1 ? now : agents[index].createdAt
    agent.updatedAt = now
    if (index === -1) agents.push(agent)
    else agents[index] = agent
    writeAgents(this.file, agents)
    return agent
  }

  delete(id) {
    const agents = this.read()
    const index = agents.findIndex((entry) => entry.id === id)
    if (index === -1) throw notFound(`user agent not found: ${id}`)
    const [removed] = agents.splice(index, 1)
    writeAgents(this.file, agents)
    return removed
  }
}

/**
 * Live registration of the stored agents. `sync` runs at plugin load (inside
 * the `agentPresets` injection); `apply` re-registers one agent after a save;
 * `remove` unregisters before a delete. Registration failures are kept as
 * state, never thrown at the caller: the roster shows them as broken and the
 * agent stays editable.
 */
export class UserAgentRuntime {
  constructor({ store, getRegistry, log = () => {} }) {
    this.store = store
    this.getRegistry = getRegistry
    this.log = log
    this.disposers = new Map()
    this.errors = new Map()
    this.disposed = false
  }

  registry() {
    try {
      const registry = typeof this.getRegistry === 'function' ? this.getRegistry() : null
      return registry !== null && typeof registry?.register === 'function' ? registry : null
    } catch {
      return null
    }
  }

  status(id) {
    if (this.disposers.has(id)) return { state: 'registered', error: null }
    if (this.errors.has(id)) return { state: 'failed', error: this.errors.get(id) }
    return { state: 'unregistered', error: null }
  }

  /** Register every stored agent; called once the registry service appears. */
  async sync() {
    if (this.disposed) return
    const registry = this.registry()
    if (registry === null) return
    for (const agent of this.store.read()) {
      if (this.disposed) return
      await this.apply(agent)
    }
  }

  /** (Re-)register one agent: dispose the previous registration first. */
  async apply(agent) {
    await this.remove(agent.id)
    if (this.disposed) return
    const registry = this.registry()
    if (registry === null) return
    try {
      const dispose = await registry.register(buildDefinition(agent))
      if (this.disposed) {
        await dispose()
        return
      }
      // DSH's registry resolves register() even when preset activation failed,
      // recording the failure as `broken` on the roster row instead. Read the
      // row back so a broken expert is never reported as live.
      let broken = null
      if (typeof registry.list === 'function') {
        try {
          const rows = await registry.list()
          const row = (Array.isArray(rows) ? rows : []).find((entry) => entry?.id === agent.id)
          if (typeof row?.broken === 'string' && row.broken !== '') broken = row.broken
          else if (row?.broken === true) broken = 'agent preset failed to activate'
        } catch (error) {
          this.log(`[qols-studio] user agent '${agent.id}' roster check failed: ${messageOf(error)}`)
        }
      }
      if (this.disposed) {
        await dispose()
        return
      }
      if (broken !== null) {
        try {
          await dispose()
        } catch (error) {
          this.log(`[qols-studio] user agent '${agent.id}' dispose after failure failed: ${messageOf(error)}`)
        }
        this.errors.set(agent.id, broken)
        this.log(`[qols-studio] user agent '${agent.id}' not registered: ${broken}`)
        return
      }
      this.disposers.set(agent.id, dispose)
      this.errors.delete(agent.id)
    } catch (error) {
      this.errors.set(agent.id, messageOf(error))
      this.log(`[qols-studio] user agent '${agent.id}' not registered: ${messageOf(error)}`)
    }
  }

  /** Unregister one agent if this runtime registered it. */
  async remove(id) {
    const dispose = this.disposers.get(id)
    this.disposers.delete(id)
    this.errors.delete(id)
    if (typeof dispose === 'function') {
      try {
        await dispose()
      } catch (error) {
        this.log(`[qols-studio] user agent '${id}' unregister failed: ${messageOf(error)}`)
      }
    }
  }

  async disposeAll() {
    this.disposed = true
    for (const id of [...this.disposers.keys()]) await this.remove(id)
    this.errors.clear()
  }
}
