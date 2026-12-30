/**
 * Rules: always-apply instructions that QoLs adds to the system prompt.
 *
 * DSH has no `.mdc`/glob rule engine, but it does expose
 * `ctx.systemPrompt.section({ name, order, text })`. Studio keeps every rule in
 * plain files (`<project>/.dsh/rules/<name>.md`, `<DSH_HOME>/rules/<name>.md`)
 * and the host registers one system-prompt section per enabled rule. Each
 * section has a dynamic text callback, so an edit reaches the model on the next
 * assembly without a restart; adding, disabling or removing a rule re-syncs the
 * registrations. There are no artificial length caps: a rule body, description
 * or file may be as large as the model context window allows.
 *
 * The file format is deliberately small: YAML-ish frontmatter with `name`,
 * `description` and an optional `enabled: false`, then the markdown body. The
 * body is the instruction text, unchanged, so what the preview shows is what
 * the model receives.
 */

import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { dshHome, messageOf, readOwnJson, writeAtomic } from '../util.js'
import { workspaceProjectDir } from './roots.js'

const NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/

/** Section name prefix and order used when the host mounts rules into the prompt. */
export const RULES_SECTION = 'qols:rules'
export const RULES_ORDER = 9000

function unquote(value) {
  const text = String(value).trim()
  if (text.length >= 2) {
    const first = text[0]
    const last = text[text.length - 1]
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) return text.slice(1, -1)
  }
  return text
}

function quote(value) {
  return JSON.stringify(String(value))
}

/**
 * Split frontmatter from the body. Returns `error: 'missing frontmatter'` for a
 * body-only file, so the panel can point at the broken file instead of hiding
 * it.
 */
export function parseRuleFile(raw) {
  const text = String(raw)
  const match = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)
  if (match === null) {
    return { data: {}, body: text.trim(), error: 'missing frontmatter' }
  }
  const data = {}
  for (const line of match[1].split(/\r?\n/)) {
    if (line.trim() === '' || /\s/.test(line[0] ?? '') || line.trim().startsWith('#')) continue
    const index = line.indexOf(':')
    if (index <= 0) continue
    const key = line.slice(0, index).trim()
    const value = unquote(line.slice(index + 1))
    if (key === 'enabled') data.enabled = value !== 'false'
    else data[key] = value
  }
  return { data, body: text.slice(match[0].length).trim(), error: null }
}

/** Render one rule file; `enabled: false` is written, `true` is the default. */
export function serializeRule(rule) {
  const lines = [
    '---',
    `name: ${quote(rule.name)}`,
    `description: ${quote(rule.description)}`,
  ]
  if (rule.enabled === false) lines.push('enabled: false')
  lines.push('---', '')
  return `${lines.join('\n')}\n${String(rule.body).trim()}\n`
}

/** Normalize and validate one definition; `errors` empty means writable. */
export function validateRule(input) {
  const raw = input !== null && typeof input === 'object' ? input : {}
  const errors = []
  const name = typeof raw.name === 'string' ? raw.name.trim() : ''
  const description = typeof raw.description === 'string' ? raw.description.trim() : ''
  const body = typeof raw.body === 'string' ? raw.body : ''

  if (!NAME.test(name)) {
    errors.push('name must be kebab-case (a-z, 0-9 and single dashes)')
  }
  if (description === '') errors.push('description is required')
  if (body.trim() === '') errors.push('body is required')

  return { errors, name, description, body, enabled: raw.enabled !== false }
}

/**
 * Writable rule roots. Same project discovery as skills: the workspace DSH was
 * last used in, resolved to its nearest `.git` ancestor, because the DSH host
 * runs with the application directory as cwd.
 */
export function rulesRoots() {
  const projectDir = workspaceProjectDir()
  return {
    project: projectDir === null
      ? null
      : { id: 'project', dir: join(projectDir, '.dsh', 'rules'), projectDir },
    user: { id: 'user', dir: join(dshHome(), 'rules') },
  }
}

function readOne(root, file, name, source, log) {
  let raw = ''
  try {
    raw = readFileSync(file, 'utf8')
  } catch (error) {
    log(`[qols] studio could not read ${file}: ${messageOf(error)}`)
    return { name, source, path: file, valid: false, problems: ['file cannot be read'], body: '', description: '', enabled: false }
  }
  const parsed = parseRuleFile(raw)
  const checked = validateRule({
    name: typeof parsed.data.name === 'string' ? parsed.data.name : name,
    description: parsed.data.description,
    body: parsed.body,
    enabled: parsed.data.enabled,
  })
  const problems = [...checked.errors]
  if (parsed.error !== null) problems.push(parsed.error)
  if (typeof parsed.data.name === 'string' && parsed.data.name !== name) {
    problems.push(`frontmatter name is "${parsed.data.name}", file is "${name}.md"`)
  }
  return {
    name,
    source,
    path: file,
    description: typeof parsed.data.description === 'string' ? parsed.data.description : '',
    body: parsed.body,
    enabled: parsed.data.enabled !== false,
    valid: problems.length === 0,
    problems,
    bytes: Buffer.byteLength(raw, 'utf8'),
    updatedAt: (() => {
      try {
        return statSync(file).mtime.toISOString()
      } catch {
        return null
      }
    })(),
  }
}

/** Every rule under both roots; unreadable files are reported, never thrown. */
export function listRules(roots, log = () => {}) {
  const rows = []
  for (const source of ['project', 'user']) {
    const root = roots[source] ?? null
    if (root === null || !existsSync(root.dir)) continue
    let entries = []
    try {
      entries = readdirSync(root.dir, { withFileTypes: true })
    } catch (error) {
      log(`[qols] studio could not list ${root.dir}: ${messageOf(error)}`)
      continue
    }
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.md')) continue
      const name = entry.name.slice(0, -'.md'.length)
      if (!NAME.test(name)) continue
      rows.push(readOne(root, join(root.dir, entry.name), name, source, log))
    }
  }
  return rows.sort((left, right) => left.name.localeCompare(right.name) || left.source.localeCompare(right.source))
}

/** One rule's complete prompt section text, with no truncation. */
export function renderRule(rule) {
  const block = [
    `# Rule: ${rule.name} (managed in Prompt Studio)`,
    'This rule applies to every task in this workspace.',
  ]
  if (rule.description !== '') block.push('', rule.description)
  block.push('', rule.body.trim())
  return block.join('\n')
}

/** Stable system-prompt section name for one rule. */
export function ruleSectionName(rule) {
  return `${RULES_SECTION}:${rule.name}:${rule.source}`
}

/** All enabled, valid rules as one merged preview text. */
export function renderRules(rules) {
  return rules
    .filter((rule) => rule.valid === true && rule.enabled === true)
    .map((rule) => renderRule(rule))
    .join('\n\n')
}

/** Enabled, valid rules as individually mountable prompt sections. */
export function renderRuleSections(rules) {
  const sections = []
  for (const rule of rules) {
    if (rule.valid !== true || rule.enabled !== true) continue
    const name = ruleSectionName(rule)
    const text = renderRule(rule)
    sections.push({
      key: name,
      name,
      rule: rule.name,
      source: rule.source,
      order: RULES_ORDER,
      text,
      bytes: Buffer.byteLength(text, 'utf8'),
    })
  }
  return sections
}

const RULES_CACHE_VERSION = 2

/**
 * File metadata that fully determines what `listRules` + `renderRules` would
 * produce for the system-prompt mount: root directories plus every candidate
 * rule file's size and timestamps. Reading it needs `readdirSync` and one
 * `statSync` per file, never a file read or parse.
 */
function rulesSignature(roots, log) {
  const dirs = {
    project: typeof roots?.project?.dir === 'string' ? roots.project.dir : null,
    user: typeof roots?.user?.dir === 'string' ? roots.user.dir : null,
  }
  const files = []
  for (const source of ['project', 'user']) {
    const root = roots?.[source] ?? null
    if (root === null || typeof root.dir !== 'string') continue
    let entries = []
    try {
      entries = readdirSync(root.dir, { withFileTypes: true })
    } catch (error) {
      if (error?.code === 'ENOENT') continue
      log(`[qols] studio rules cache check skipped for ${root.dir}: ${messageOf(error)}`)
      return null
    }
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.md')) continue
      const name = entry.name.slice(0, -'.md'.length)
      if (!NAME.test(name)) continue
      let info
      try {
        info = statSync(join(root.dir, entry.name))
      } catch (error) {
        if (error?.code === 'ENOENT') {
          log(`[qols] studio rules cache check skipped for ${entry.name}: ${messageOf(error)}`)
          return null
        }
        log(`[qols] studio rules cache check skipped for ${entry.name}: ${messageOf(error)}`)
        return null
      }
      if (!info.isFile()) continue
      files.push({ source, name, size: info.size, mtimeMs: info.mtimeMs, ctimeMs: info.ctimeMs })
    }
  }
  files.sort((left, right) => left.name.localeCompare(right.name) || left.source.localeCompare(right.source))
  return { dirs, files }
}

function sameRulesSignature(left, right) {
  if (left === null || right === null || typeof left !== 'object' || typeof right !== 'object') return false
  if (left.dirs?.project !== right.dirs?.project || left.dirs?.user !== right.dirs?.user) return false
  if (!Array.isArray(left.files) || !Array.isArray(right.files) || left.files.length !== right.files.length) return false
  for (let index = 0; index < left.files.length; index += 1) {
    const a = left.files[index]
    const b = right.files[index]
    if (a?.source !== b?.source || a?.name !== b?.name || a?.size !== b?.size
      || a?.mtimeMs !== b?.mtimeMs || a?.ctimeMs !== b?.ctimeMs) return false
  }
  return true
}

function buildMountData(rules) {
  const sections = renderRuleSections(rules)
  return {
    sections: sections.map(({ key, name, rule, source, order, text, bytes }) => ({
      key, name, rule, source, order, text, bytes,
    })),
    text: sections.map((section) => section.text).join('\n\n'),
  }
}

function validCachedSection(section) {
  return section !== null && typeof section === 'object'
    && typeof section.name === 'string' && section.name.startsWith(`${RULES_SECTION}:`)
    && typeof section.rule === 'string' && typeof section.source === 'string'
    && typeof section.text === 'string'
    && Number.isFinite(section.order)
}

/**
 * Prompt sections the host mounts, using a persistent cache validated by file
 * metadata so an unchanged rule set avoids reading and parsing every markdown
 * file during startup. Any missing, unreadable or stale cache falls back to the
 * full scan and refreshes the cache.
 */
export function rulesMountData(roots, options = {}) {
  const log = typeof options.log === 'function' ? options.log : () => {}
  const cacheFile = typeof options.cacheFile === 'string' && options.cacheFile !== ''
    ? options.cacheFile
    : join(dshHome(), 'storages', 'qols', 'studio', 'rules-cache.json')
  const signature = rulesSignature(roots, log)
  if (signature !== null) {
    let cached = null
    try {
      cached = readOwnJson(cacheFile, null, log)
    } catch (error) {
      log(`[qols] studio rules cache unreadable: ${messageOf(error)}`)
    }
    if (cached !== null && typeof cached === 'object' && cached.version === RULES_CACHE_VERSION
      && Array.isArray(cached.sections) && cached.sections.every(validCachedSection)
      && sameRulesSignature(cached.signature, signature)) {
      return {
        sections: cached.sections.map((section) => ({
          key: section.name,
          name: section.name,
          rule: section.rule,
          source: section.source,
          order: section.order,
          text: section.text,
          bytes: Buffer.byteLength(section.text, 'utf8'),
        })),
        text: typeof cached.text === 'string' ? cached.text : cached.sections.map((section) => section.text).join('\n\n'),
      }
    }
  }
  const rules = listRules(roots, log)
  const data = buildMountData(rules)
  if (signature !== null) {
    try {
      mkdirSync(dirname(cacheFile), { recursive: true })
      writeAtomic(cacheFile, `${JSON.stringify({
        version: RULES_CACHE_VERSION,
        signature,
        count: rules.length,
        bytes: Buffer.byteLength(data.text, 'utf8'),
        updatedAt: new Date().toISOString(),
        text: data.text,
        sections: data.sections,
      }, null, 2)}\n`)
    } catch (error) {
      log(`[qols] studio rules cache not written: ${messageOf(error)}`)
    }
  }
  return data
}

/** Exact merged prompt text; kept for callers that only need the preview. */
export function rulesMountText(roots, options = {}) {
  return rulesMountData(roots, options).text
}

function targetFile(root, name) {
  return join(root.dir, `${name}.md`)
}

/**
 * Create or update a rule. Throws `INVALID` for a bad definition and `NO_ROOT`
 * when the project root is unavailable.
 */
export function writeRule(roots, input, log = () => {}) {
  const rule = validateRule(input)
  if (rule.errors.length > 0) {
    const error = new Error(rule.errors.join('; '))
    error.code = 'INVALID'
    throw error
  }
  const source = input?.source === 'project' ? 'project' : input?.source === 'user' ? 'user' : null
  if (source === null) {
    const error = new Error('source must be "project" or "user"')
    error.code = 'INVALID'
    throw error
  }
  const root = roots[source] ?? null
  if (root === null) {
    const error = new Error('the project rules root is not available (no .git ancestor)')
    error.code = 'NO_ROOT'
    throw error
  }
  const file = targetFile(root, rule.name)
  try {
    mkdirSync(root.dir, { recursive: true })
    writeAtomic(file, serializeRule(rule))
  } catch (error) {
    log(`[qols] studio could not write ${file}: ${messageOf(error)}`)
    throw error
  }
  return { name: rule.name, source, path: file }
}

/** Remove one rule file; returns its path. */
export function deleteRule(roots, source, name, log = () => {}) {
  if (!NAME.test(String(name)) || (source !== 'project' && source !== 'user')) {
    const error = new Error('a valid source and kebab-case name are required')
    error.code = 'INVALID'
    throw error
  }
  const root = roots[source] ?? null
  if (root === null) {
    const error = new Error('the project rules root is not available (no .git ancestor)')
    error.code = 'NO_ROOT'
    throw error
  }
  const file = targetFile(root, name)
  if (!existsSync(file)) {
    const error = new Error(`rule "${name}" does not exist in the ${source} root`)
    error.code = 'NOT_FOUND'
    throw error
  }
  try {
    rmSync(file, { force: true })
  } catch (error) {
    log(`[qols] studio could not delete ${file}: ${messageOf(error)}`)
    throw error
  }
  return file
}
