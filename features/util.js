/**
 * Shared host helpers for QoL features.
 *
 * `messageOf` / `json` / `readJsonBody` / `query` used to live in several host
 * modules with slightly different contracts. Now there is one implementation,
 * and every feature imports it.
 */

import { closeSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { basename, dirname, join } from 'node:path'
import { homedir } from 'node:os'

export function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Reads one of the plugin's own JSON files.
 *
 * A file the plugin cannot parse must not crash a feature, and it must not be
 * silently replaced by defaults either: the next save would destroy the bytes
 * the user may still want. So the corrupt file is moved aside as
 * `<name>.corrupt-<timestamp>` and the caller continues from `fallback`.
 */
export function readOwnJson(file, fallback = null, log = () => {}) {
  let text
  try {
    text = readFileSync(file, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') return fallback
    throw error
  }
  try {
    return JSON.parse(text)
  } catch (error) {
    const quarantine = `${file}.corrupt-${Date.now()}`
    try {
      renameSync(file, quarantine)
      log(`[qols] ${basename(file)} is not valid JSON; moved to ${basename(quarantine)} (${messageOf(error)})`)
    } catch (renameError) {
      log(`[qols] ${basename(file)} is not valid JSON and could not be moved aside: ${messageOf(renameError)}`)
    }
    return fallback
  }
}

/**
 * Persist text through a sibling temporary file and an atomic rename.
 *
 * Callers get a real error when the write fails instead of a swallowed log, so
 * an HTTP route can report 500 and the user does not believe the change was
 * saved. The temporary name is unique per process and write, which keeps two
 * concurrent saves of the same file from clobbering each other's temp file.
 */
export function writeAtomic(file, text) {
  mkdirSync(dirname(file), { recursive: true })
  const temporary = `${file}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`
  let fd
  try {
    fd = openSync(temporary, 'wx')
    writeSync(fd, text, null, 'utf8')
    try {
      fsyncSync(fd)
    } catch {
      // Some filesystems do not support fsync on a regular file; rename is still atomic.
    }
    closeSync(fd)
    fd = undefined
    renameSync(temporary, file)
  } catch (error) {
    if (fd !== undefined) {
      try { closeSync(fd) } catch {}
    }
    try { unlinkSync(temporary) } catch {}
    throw error
  }
}

/** JSON response with no-store caching and an exact content length. */
export function json(res, status, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

/** Bounded JSON-object body reader. Rejects on oversized, malformed or non-object input. */
export function readJsonBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let settled = false
    let tooLarge = false
    const fail = (message, code) => {
      if (settled) return
      settled = true
      const error = new Error(message)
      error.code = code
      reject(error)
    }
    req.on('data', (chunk) => {
      if (tooLarge || settled) return
      size += chunk.length
      if (size > limit) {
        tooLarge = true
        chunks.length = 0
        // Keep draining instead of destroying the socket: the route still has
        // to send its 400 response, and destroying first resets the connection.
        fail('request body is too large', 'BODY_TOO_LARGE')
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (settled) return
      if (chunks.length === 0) {
        settled = true
        resolve({})
        return
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
          fail('request body must be a JSON object', 'BODY_INVALID')
          return
        }
        settled = true
        resolve(parsed)
      } catch {
        fail('request body is not valid JSON', 'BODY_INVALID')
      }
    })
    req.on('error', (error) => fail(messageOf(error), 'BODY_INVALID'))
  })
}

/** One query parameter from a request URL, without throwing on odd input. */
export function query(req, key) {
  try {
    return new URL(req.url ?? '/', 'http://qols.local').searchParams.get(key) ?? undefined
  } catch {
    return undefined
  }
}

/** DSH home directory: the profile root, or ~/.dsh when the harness is absent. */
export function dshHome() {
  const env = process.env.DSH_HOME
  if (typeof env === 'string' && env.trim() !== '') return env
  return join(homedir(), '.dsh')
}

/** `storages/qols/<name>` under the DSH home. */
export function qolsStorage(name) {
  return join(dshHome(), 'storages', 'qols', name)
}
