/**
 * Per-session personal experts.
 *
 * A personal expert is a studio-managed agent preset. Unlike a built-in DSH
 * agent preset, choosing it in the composer must not start a new chat: the
 * chosen expert is stored against the current session id and injected as a
 * dynamic `systemPrompt.context` contribution on every assembly/turn. The
 * session's real DSH preset (and therefore its tools and mode) is untouched.
 */

import { join } from 'node:path'
import { messageOf, readOwnJson, writeAtomic } from '../util.js'

export const SESSION_EXPERTS_VERSION = 1
export const EXPERT_CONTEXT_NAME = 'qols:expert'
export const EXPERT_CONTEXT_ORDER = 230
export const MAX_SESSION_EXPERTS = 500

const SESSION_ID = /^[A-Za-z0-9._:-]{1,200}$/
const AGENT_ID = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/

function invalid(message) {
  const error = new Error(message)
  error.code = 'INVALID'
  return error
}

function notFound(message) {
  const error = new Error(message)
  error.code = 'NOT_FOUND'
  return error
}

export function normalizeSessionId(value) {
  if (typeof value !== 'string') throw invalid('sessionId is required')
  const id = value.trim()
  if (!SESSION_ID.test(id)) throw invalid('sessionId must be 1-200 characters of letters, digits, dot, colon, underscore or dash')
  return id
}

function normalizeAgentId(value) {
  if (typeof value !== 'string') throw invalid('agentId must be a string or null')
  const id = value.trim()
  if (id === '') return ''
  if (!AGENT_ID.test(id) || id.length > 80) throw invalid('agentId must be a kebab-case id up to 80 characters')
  return id
}

/** Read the whole session -> agent map, ignoring malformed rows. */
export function readSessionExperts(file, log = () => {}) {
  const raw = readOwnJson(file, null, log)
  const sessions = {}
  if (raw === null || typeof raw !== 'object' || raw.sessions === null || typeof raw.sessions !== 'object' || Array.isArray(raw.sessions)) {
    return sessions
  }
  for (const [sessionId, entry] of Object.entries(raw.sessions)) {
    if (!SESSION_ID.test(sessionId) || entry === null || typeof entry !== 'object') continue
    if (typeof entry.agentId !== 'string' || !AGENT_ID.test(entry.agentId) || entry.agentId.length > 80) continue
    sessions[sessionId] = {
      agentId: entry.agentId,
      updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : '',
    }
  }
  return sessions
}

export function writeSessionExperts(file, sessions) {
  const body = JSON.stringify({ version: SESSION_EXPERTS_VERSION, sessions }, null, 2)
  writeAtomic(file, `${body}\n`)
}

export class SessionExpertStore {
  constructor({ dir, log = () => {} }) {
    this.file = join(dir, 'session-experts.json')
    this.log = log
  }

  read() {
    return readSessionExperts(this.file, this.log)
  }

  get(sessionId) {
    let id
    try {
      id = normalizeSessionId(sessionId)
    } catch {
      return null
    }
    return this.read()[id] ?? null
  }

  set(sessionId, agentId) {
    const id = normalizeSessionId(sessionId)
    const target = normalizeAgentId(agentId)
    if (target === '') return this.clear(id)
    const sessions = this.read()
    sessions[id] = { agentId: target, updatedAt: new Date().toISOString() }
    const entries = Object.entries(sessions)
    if (entries.length > MAX_SESSION_EXPERTS) {
      entries.sort((left, right) => {
        const a = left[1]?.updatedAt ?? ''
        const b = right[1]?.updatedAt ?? ''
        return a < b ? -1 : a > b ? 1 : 0
      })
      for (const [oldId] of entries.slice(0, entries.length - MAX_SESSION_EXPERTS)) delete sessions[oldId]
    }
    writeSessionExperts(this.file, sessions)
    return sessions[id]
  }

  clear(sessionId) {
    const id = normalizeSessionId(sessionId)
    const sessions = this.read()
    if (!Object.hasOwn(sessions, id)) return false
    delete sessions[id]
    writeSessionExperts(this.file, sessions)
    return true
  }

  /** Remove every session that pointed at an agent being deleted. */
  clearAgent(agentId) {
    const sessions = this.read()
    let removed = 0
    for (const [id, entry] of Object.entries(sessions)) {
      if (entry.agentId === agentId) {
        delete sessions[id]
        removed += 1
      }
    }
    if (removed > 0) writeSessionExperts(this.file, sessions)
    return removed
  }
}

/** Public metadata for the composer; never includes persona text. */
export function resolveSessionExpert(store, agentStore, sessionId) {
  const row = store?.get(sessionId)
  if (row === null || row === undefined) return null
  const agent = agentStore.get(row.agentId)
  if (agent === null) return null
  return { id: agent.id, name: agent.name, description: agent.description }
}

/** Text placed into the runtime-context snapshot for the active expert. */
export function expertContextText(agent) {
  if (agent === null || agent === undefined) return ''
  const name = typeof agent.name === 'string' && agent.name.trim() !== '' ? agent.name.trim() : agent.id
  const lines = [
    `## Personal expert: ${name}`,
    `The user attached the personal expert "${name}" to this chat. Apply the expert instructions to every reply in this session until another expert is chosen or it is removed. This expert does not change the chat mode or the available tools.`,
  ]
  const description = typeof agent.description === 'string' ? agent.description.trim() : ''
  if (description !== '') lines.push(`Role: ${description}`)
  const persona = typeof agent.persona === 'string' ? agent.persona.trim() : ''
  if (persona !== '') lines.push('', persona)
  return lines.join('\n')
}

export function sessionIdOf(context) {
  const session = context?.session
  if (session !== null && session !== undefined && typeof session.id === 'string' && session.id !== '') return session.id
  const agent = context?.agent
  if (agent !== null && agent !== undefined && typeof agent.id === 'string' && agent.id !== '') return agent.id
  return ''
}

/**
 * Build the global dynamic context contribution. The text callback reads the
 * stores on every assembly, so choosing, changing or clearing an expert
 * reaches the next model turn without re-registering the context.
 */
export function createExpertContext({ store, agentStore, log = () => {} }) {
  return {
    name: EXPERT_CONTEXT_NAME,
    order: EXPERT_CONTEXT_ORDER,
    interpolate: false,
    required: true,
    text(context) {
      try {
        const sessionId = sessionIdOf(context)
        if (sessionId === '') return ''
        const row = store.get(sessionId)
        if (row === null) return ''
        const agent = agentStore.get(row.agentId)
        return expertContextText(agent)
      } catch (error) {
        log(`[qols-studio] session expert context failed: ${messageOf(error)}`)
        return ''
      }
    },
  }
}
