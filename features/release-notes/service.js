/**
 * Official DSH release notes: GitHub API fetch with a persistent cache.
 *
 * The cache lives in `<DSH_HOME>/storages/qols/releases/cache.json`. No
 * network request runs at plugin startup: an existing cache answers directly,
 * `?refresh=1` asks for a fresh fetch, and an empty cache fetches once on the
 * first request. A failed refresh keeps the cached snapshot usable.
 */

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { messageOf, qolsStorage, readOwnJson, writeAtomic } from '../util.js'
import {
  RELEASES_REPO,
  RELEASES_SOURCE_URL,
  annotateReleases,
  detectInstalledVersion,
  normalizeCachedRelease,
  releaseFromApi,
  sortReleases,
} from './parse.js'

export { RELEASES_SOURCE_URL }
export const RELEASES_API_URL = `https://api.github.com/repos/${RELEASES_REPO}/releases?per_page=20`
export const RELEASES_CACHE_VERSION = 1
export const RELEASES_TTL_MS = 6 * 60 * 60 * 1000
export const RELEASES_TIMEOUT_MS = 10_000
export const RELEASES_MAX_BYTES = 2 * 1024 * 1024

function responseText(response) {
  return response.text().then((text) => {
    if (typeof text !== 'string') throw new Error('GitHub returned an empty response')
    if (text.length > RELEASES_MAX_BYTES) throw new Error('GitHub response is too large')
    return text
  })
}

export function createReleaseNotesService(options = {}) {
  const log = typeof options.log === 'function' ? options.log : () => {}
  const dir = typeof options.dir === 'string' && options.dir !== '' ? options.dir : qolsStorage('releases')
  const cacheFile = join(dir, 'cache.json')
  const apiUrl = typeof options.apiUrl === 'string' && options.apiUrl !== '' ? options.apiUrl : RELEASES_API_URL
  const sourceUrl = RELEASES_SOURCE_URL
  const now = typeof options.now === 'function' ? options.now : () => Date.now()
  const fetchImpl = typeof options.fetchImpl === 'function'
    ? options.fetchImpl
    : (url, init) => globalThis.fetch(url, init)
  const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : RELEASES_TIMEOUT_MS
  const ttlMs = Number.isFinite(options.ttlMs) && options.ttlMs >= 0 ? options.ttlMs : RELEASES_TTL_MS
  let installedCache
  let inFlight = null

  function installed() {
    if (installedCache === undefined) installedCache = detectInstalledVersion(options)
    return installedCache
  }

  function readCache() {
    let raw
    try {
      raw = readOwnJson(cacheFile, null, log)
    } catch (error) {
      log(`[qols-releases] cache unreadable: ${messageOf(error)}`)
      return null
    }
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
    if (raw.version !== RELEASES_CACHE_VERSION || !Array.isArray(raw.releases)) return null
    const fetchedAt = Number(raw.fetchedAt)
    if (!Number.isFinite(fetchedAt) || fetchedAt <= 0) return null
    const releases = sortReleases(raw.releases.map(normalizeCachedRelease).filter((release) => release !== null))
    if (releases.length === 0) return null
    return { fetchedAt, releases }
  }

  async function fetchReleases() {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    if (typeof timer.unref === 'function') timer.unref()
    try {
      const response = await fetchImpl(apiUrl, {
        method: 'GET',
        headers: {
          accept: 'application/vnd.github+json',
          'user-agent': 'dsh-qols',
          'x-github-api-version': '2022-11-28',
        },
        signal: controller.signal,
      })
      if (response === null || typeof response !== 'object') throw new Error('GitHub returned no response')
      if (response.ok !== true) {
        const status = Number.isInteger(response.status) ? response.status : 'error'
        throw new Error(`GitHub API HTTP ${status}`)
      }
      const text = await responseText(response)
      let parsed
      try {
        parsed = JSON.parse(text)
      } catch {
        throw new Error('GitHub returned invalid JSON')
      }
      if (!Array.isArray(parsed)) throw new Error('GitHub returned an unexpected response')
      const releases = sortReleases(parsed.map(releaseFromApi).filter((release) => release !== null))
      if (releases.length === 0) throw new Error('GitHub returned no releases')
      return releases
    } catch (error) {
      if (error?.name === 'AbortError') throw new Error('GitHub request timed out')
      throw error
    } finally {
      clearTimeout(timer)
    }
  }

  function refresh() {
    if (inFlight !== null) return inFlight
    inFlight = (async () => {
      try {
        const releases = await fetchReleases()
        const payload = { version: RELEASES_CACHE_VERSION, fetchedAt: now(), releases }
        try {
          mkdirSync(dir, { recursive: true })
          writeAtomic(cacheFile, `${JSON.stringify(payload)}\n`)
        } catch (error) {
          log(`[qols-releases] cache not written (${cacheFile}): ${messageOf(error)}`)
        }
        return payload
      } finally {
        inFlight = null
      }
    })()
    return inFlight
  }

  async function getSnapshot(optionsForCall = {}) {
    const refreshRequested = optionsForCall.refresh === true
    const existing = readCache()
    let cache = existing
    let refreshed = false
    let refreshError = null
    if (refreshRequested || existing === null) {
      try {
        cache = await refresh()
        refreshed = true
      } catch (error) {
        refreshError = messageOf(error)
        if (existing === null) {
          const failure = new Error(refreshError)
          failure.code = 'RELEASES_UNAVAILABLE'
          throw failure
        }
      }
    }
    const current = installed()
    const nowMs = now()
    const ageMs = cache === null ? 0 : Math.max(0, nowMs - cache.fetchedAt)
    const stale = cache !== null && ageMs > ttlMs
    const releases = cache === null ? [] : annotateReleases(cache.releases, current.version)
    const latest = releases.length > 0 ? releases[0] : null
    return {
      ok: true,
      generatedAt: new Date(nowMs).toISOString(),
      installed: {
        version: current.version,
        tag: current.version === null ? null : `dsh-v${current.version}`,
        commit: current.commit,
      },
      latest: latest === null ? null : {
        tag: latest.tag,
        version: latest.version,
        name: latest.name,
        publishedAt: latest.publishedAt,
        prerelease: latest.prerelease,
        htmlUrl: latest.htmlUrl,
      },
      fetchedAt: cache === null ? null : new Date(cache.fetchedAt).toISOString(),
      stale,
      refreshed,
      fromCache: !refreshed && cache !== null,
      refreshError,
      sourceUrl,
      releases,
    }
  }

  return { getSnapshot, refresh, readCache, cacheFile, dir }
}
