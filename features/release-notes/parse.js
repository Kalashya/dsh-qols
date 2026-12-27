/**
 * Pure helpers for DSH release notes fetched from the official GitHub repo.
 * No filesystem or network access lives here so the parsing rules stay cheap
 * to test and are shared by the service and its cache validator.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

export const RELEASES_REPO = 'deepseek-ai/deepseek-harness'
export const RELEASES_SOURCE_URL = `https://github.com/${RELEASES_REPO}/releases`
const RELEASES_URL_PREFIX = `https://github.com/${RELEASES_REPO}/`
export const NOTE_LIMIT = 60 * 1024
const RAW_BODY_LIMIT = 200 * 1024
const TAG_LIMIT = 120
const NAME_LIMIT = 200

const SEMVER = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/
const CJK = /[\u3400-\u9fff]/
const LANGUAGE_LINE = /^\[中文\]\(#cn-[^)]+\)\s*\|\s*\[English\]\(#en-[^)]+\)\s*$/u
const SECTION_HEADING = /^<h3\b[^>]*\bid=["'](cn|en)-[^"']*["'][^>]*>/i

/** Parse a semver string (with optional `v` and prerelease/build parts). */
export function parseVersion(value) {
  const text = typeof value === 'string' ? value.trim() : ''
  const match = SEMVER.exec(text)
  if (match === null) return null
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] === undefined ? [] : match[4].split('.'),
    build: match[5] === undefined ? null : match[5],
    raw: text,
  }
}

/** Semver comparison; returns null when either side is not a version. */
export function compareVersions(left, right) {
  const a = parseVersion(left)
  const b = parseVersion(right)
  if (a === null || b === null) return null
  for (const key of ['major', 'minor', 'patch']) {
    if (a[key] !== b[key]) return a[key] > b[key] ? 1 : -1
  }
  if (a.prerelease.length === 0 && b.prerelease.length === 0) return 0
  if (a.prerelease.length === 0) return 1
  if (b.prerelease.length === 0) return -1
  const length = Math.max(a.prerelease.length, b.prerelease.length)
  for (let index = 0; index < length; index += 1) {
    const leftPart = a.prerelease[index]
    const rightPart = b.prerelease[index]
    if (leftPart === undefined) return -1
    if (rightPart === undefined) return 1
    if (leftPart === rightPart) continue
    const leftNumeric = /^\d+$/.test(leftPart)
    const rightNumeric = /^\d+$/.test(rightPart)
    if (leftNumeric && rightNumeric) return Number(leftPart) > Number(rightPart) ? 1 : -1
    if (leftNumeric !== rightNumeric) return leftNumeric ? -1 : 1
    return leftPart > rightPart ? 1 : -1
  }
  return 0
}

/** `dsh-v0.4.0-rc.1` (or plain `v0.4.0`) -> `0.4.0-rc.1`; null if not a version. */
export function versionFromTag(tag) {
  if (typeof tag !== 'string') return null
  let text = tag.trim()
  if (/^dsh-/i.test(text)) text = text.slice(4)
  if (/^v/i.test(text)) text = text.slice(1)
  return parseVersion(text) === null ? null : text
}

function fallbackReleaseUrl(tag) {
  return `${RELEASES_SOURCE_URL}/tag/${encodeURIComponent(tag)}`
}

function officialUrl(value) {
  if (typeof value !== 'string' || value.length > 500) return null
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'https:' || url.hostname.toLowerCase() !== 'github.com') return null
    if (url.pathname !== `/${RELEASES_REPO}` && !url.pathname.startsWith(RELEASES_URL_PREFIX)) return null
    return url.href
  } catch {
    return null
  }
}

function toIso(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  const ms = Date.parse(value)
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null
}

function decodeEntities(text) {
  return String(text)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
}

function stripTags(text) {
  return String(text).replace(/<[^>]*>/g, '')
}

/** Convert the small HTML subset GitHub release bodies use into markdown lines. */
function cleanLine(raw) {
  let line = String(raw)
  line = line.replace(/<a\b[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, url, label) => {
    const text = stripTags(label).trim() || url
    return `[${text}](${url})`
  })
  line = line.replace(/<strong\b[^>]*>([\s\S]*?)<\/strong>/gi, '**$1**')
  line = line.replace(/<b\b[^>]*>([\s\S]*?)<\/b>/gi, '**$1**')
  line = line.replace(/<em\b[^>]*>([\s\S]*?)<\/em>/gi, '*$1*')
  line = line.replace(/<i\b[^>]*>([\s\S]*?)<\/i>/gi, '*$1*')
  line = line.replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, '`$1`')
  line = line.replace(/<br\s*\/?>/gi, '\n')
  line = line.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_, _level, title) => `\n### ${stripTags(title).trim()}\n`)
  line = line.replace(/<\/?(?:p|div|span|sub|sup|pre|details|summary|ul|ol|li)\b[^>]*>/gi, '')
  return decodeEntities(line)
}

function prepareLines(lines) {
  const out = []
  for (const raw of lines) {
    for (const part of cleanLine(raw).split('\n')) out.push(part)
  }
  return out
}

function tidy(lines) {
  const text = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
  if (text === '') return null
  if (text.length <= NOTE_LIMIT) return text
  return `${text.slice(0, NOTE_LIMIT).trimEnd()}\n\n…`
}

/** Move trailing English intro paragraphs out of a Chinese section. */
function peelEnglishIntro(lines) {
  let work = lines.slice()
  const intro = []
  while (work.length > 1) {
    while (work.length > 0 && work[work.length - 1].trim() === '') work.pop()
    if (work.length <= 1) break
    let start = work.length
    while (start > 0 && work[start - 1].trim() !== '') start -= 1
    if (start <= 1) break
    const paragraph = work.slice(start).join('\n').trim()
    if (paragraph === '' || CJK.test(paragraph)) break
    if (/^(?:[-*+]|\d+\.|#{1,6}\s|<)/.test(paragraph)) break
    if (!/[A-Za-z]{2}/.test(paragraph)) break
    intro.unshift(paragraph)
    work = work.slice(0, start)
    if (intro.length >= 3) break
  }
  return { work, intro }
}

/**
 * Split an official release body into its Chinese and English markdown notes.
 * Returns `{ zh?, en? }`; missing or empty languages are omitted. Safe against
 * arbitrary HTML because all rendering later builds React text, never HTML.
 */
export function splitReleaseNotes(raw) {
  const body = String(raw ?? '').replace(/\r\n?/g, '\n').trim().slice(0, RAW_BODY_LIMIT)
  if (body === '') return {}
  const rawLines = body.split('\n').filter((line) => !LANGUAGE_LINE.test(line.trim()))
  const cnIndex = rawLines.findIndex((line) => SECTION_HEADING.exec(line.trim())?.[1]?.toLowerCase() === 'cn')
  const enIndex = rawLines.findIndex((line) => SECTION_HEADING.exec(line.trim())?.[1]?.toLowerCase() === 'en')
  let zhLines = null
  let enLines = null
  if (cnIndex !== -1 && enIndex !== -1) {
    if (cnIndex < enIndex) {
      const peeled = peelEnglishIntro(rawLines.slice(cnIndex, enIndex))
      zhLines = peeled.work
      const english = rawLines.slice(enIndex)
      enLines = peeled.intro.length === 0
        ? english
        : [english[0], '', ...peeled.intro, '', ...english.slice(1)]
    } else {
      enLines = rawLines.slice(enIndex, cnIndex)
      zhLines = rawLines.slice(cnIndex)
    }
  } else if (cnIndex !== -1) {
    zhLines = rawLines.slice(cnIndex)
  } else if (enIndex !== -1) {
    enLines = rawLines.slice(enIndex)
  } else {
    const text = tidy(prepareLines(rawLines))
    if (text === null) return {}
    return CJK.test(text) ? { zh: text } : { en: text }
  }
  const notes = {}
  if (zhLines !== null) {
    const text = tidy(prepareLines(zhLines))
    if (text !== null) notes.zh = text
  }
  if (enLines !== null) {
    const text = tidy(prepareLines(enLines))
    if (text !== null) notes.en = text
  }
  return notes
}

function normalizeNotesInput(raw) {
  const notes = {}
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return notes
  for (const locale of ['en', 'zh']) {
    const value = raw[locale]
    if (typeof value !== 'string') continue
    const text = value.slice(0, NOTE_LIMIT).trim()
    if (text !== '') notes[locale] = text
  }
  return notes
}

function buildRelease(input) {
  if (input === null || typeof input !== 'object') return null
  const tag = typeof input.tag === 'string' ? input.tag.trim() : ''
  if (tag === '' || tag.length > TAG_LIMIT) return null
  const publishedAt = toIso(input.publishedAt)
  if (publishedAt === null) return null
  const name = typeof input.name === 'string' && input.name.trim() !== ''
    ? input.name.trim().slice(0, NAME_LIMIT)
    : tag
  return {
    tag,
    version: versionFromTag(tag),
    name,
    publishedAt,
    prerelease: input.prerelease === true,
    htmlUrl: officialUrl(input.htmlUrl) ?? fallbackReleaseUrl(tag),
    notes: normalizeNotesInput(input.notes),
  }
}

/** Convert one GitHub API release object into the cached shape, or null. */
export function releaseFromApi(raw) {
  if (raw === null || typeof raw !== 'object') return null
  return buildRelease({
    tag: raw.tag_name,
    name: raw.name,
    publishedAt: raw.published_at,
    prerelease: raw.prerelease === true,
    htmlUrl: raw.html_url,
    notes: splitReleaseNotes(raw.body),
  })
}

/** Validate one release loaded from the local cache, or null if malformed. */
export function normalizeCachedRelease(raw) {
  if (raw === null || typeof raw !== 'object') return null
  return buildRelease({
    tag: raw.tag,
    name: raw.name,
    publishedAt: raw.publishedAt,
    prerelease: raw.prerelease === true,
    htmlUrl: raw.htmlUrl,
    notes: raw.notes,
  })
}

/** Newest release first; semver order when possible, then publish date. */
export function sortReleases(releases) {
  return releases.slice().sort((left, right) => {
    if (left.version !== null && right.version !== null) {
      const order = compareVersions(left.version, right.version)
      if (order !== null && order !== 0) return -order
    }
    const leftAt = Date.parse(left.publishedAt)
    const rightAt = Date.parse(right.publishedAt)
    return (Number.isFinite(rightAt) ? rightAt : 0) - (Number.isFinite(leftAt) ? leftAt : 0)
  })
}

/** Add `current` / `newer` flags relative to the installed DSH version. */
export function annotateReleases(releases, installedVersion) {
  const installed = typeof installedVersion === 'string' && installedVersion.trim() !== '' ? installedVersion.trim() : null
  return releases.map((release) => {
    const order = installed === null ? null : compareVersions(release.version ?? '', installed)
    return {
      ...release,
      current: order === 0,
      newer: order !== null && order > 0,
    }
  })
}

/**
 * Lazy detection of the installed DSH desktop version. Reads only
 * `<resources>/app.asar/package.json` (Electron patched fs understands the
 * archive) or an explicit test override; returns nulls when unavailable.
 */
export function detectInstalledVersion(options = {}) {
  const candidates = []
  const push = (file, source) => {
    if (typeof file !== 'string' || file === '') return
    if (candidates.some((candidate) => candidate.file === file)) return
    candidates.push({ file, source })
  }
  if (typeof options.packageFile === 'string') push(options.packageFile, 'override')
  const resourcesPath = typeof options.resourcesPath === 'string'
    ? options.resourcesPath
    : (typeof process !== 'undefined' && typeof process.resourcesPath === 'string' ? process.resourcesPath : '')
  if (resourcesPath !== '') push(join(resourcesPath, 'app.asar', 'package.json'), 'resourcesPath')
  const argv = Array.isArray(options.argv)
    ? options.argv
    : (typeof process !== 'undefined' && Array.isArray(process.argv) ? process.argv : [])
  for (const arg of argv) {
    if (typeof arg !== 'string') continue
    const index = arg.toLowerCase().indexOf('app.asar')
    if (index === -1) continue
    push(join(arg.slice(0, index + 'app.asar'.length), 'package.json'), 'argv')
  }
  const execPath = typeof options.execPath === 'string'
    ? options.execPath
    : (typeof process !== 'undefined' && typeof process.execPath === 'string' ? process.execPath : '')
  if (execPath !== '') push(join(dirname(execPath), 'resources', 'app.asar', 'package.json'), 'execPath')
  for (const candidate of candidates) {
    try {
      const pkg = JSON.parse(readFileSync(candidate.file, 'utf8'))
      const version = typeof pkg?.version === 'string' ? pkg.version.trim() : ''
      if (version === '' || version.length > 64) continue
      return {
        version,
        commit: typeof pkg?.dshBuildCommit === 'string' ? pkg.dshBuildCommit.trim() : null,
        source: candidate.source,
      }
    } catch {
      // Try the next candidate; a missing package is normal outside Electron.
    }
  }
  return { version: null, commit: null, source: null }
}
