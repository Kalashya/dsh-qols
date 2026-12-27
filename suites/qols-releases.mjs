// Release notes: parsing official GitHub bodies, version flags, cache, route.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const home = mkdtempSync(join(tmpdir(), 'qols-releases-'))
process.env.DSH_HOME = home

const {
  annotateReleases,
  compareVersions,
  detectInstalledVersion,
  normalizeCachedRelease,
  releaseFromApi,
  sortReleases,
  splitReleaseNotes,
  versionFromTag,
} = await import('../features/release-notes/parse.js')
const { RELEASES_ROUTE, feature } = await import('../features/release-notes/index.js')
const { createReleaseNotesService, RELEASES_API_URL, RELEASES_SOURCE_URL } = await import('../features/release-notes/service.js')
const health = await import('../features/health.js')
const { qolsStorage } = await import('../features/util.js')

try {
  // --- versions and tags ----------------------------------------------------
  assert.equal(versionFromTag('dsh-v0.4.0-rc.1'), '0.4.0-rc.1')
  assert.equal(versionFromTag('v1.2.3'), '1.2.3')
  assert.equal(versionFromTag('0.4.0-alpha.3'), '0.4.0-alpha.3')
  assert.equal(versionFromTag('not-a-version'), null)
  assert.equal(compareVersions('0.4.0-rc.1', '0.4.0-alpha.3'), 1)
  assert.equal(compareVersions('0.4.0', '0.4.0-rc.1'), 1)
  assert.equal(compareVersions('0.4.0-rc.1', '0.4.0-rc.1'), 0)
  assert.equal(compareVersions('bad', '0.4.0'), null)

  // --- release body parsing -------------------------------------------------
  const body = [
    '[中文](#cn-v0.4.0-rc.1) | [English](#en-v0.4.0-rc.1)',
    '<h3 id="cn-v0.4.0-rc.1">新增功能</h3>',
    '- 新增搜索功能 by @alice',
    '',
    '### 问题修复',
    '- 修复启动问题',
    '',
    'This release candidate summarizes the changes since the last alpha.',
    '',
    '<h3 id="en-v0.4.0-rc.1">New Features</h3>',
    '- Add search `<code>` and [docs](https://example.invalid/x) by @alice',
    '',
    '### Bug Fixes',
    '- Fix **startup** &amp; shutdown',
    '',
    'Full Changelog: https://github.com/deepseek-ai/deepseek-harness/compare/a...b',
  ].join('\n')
  const notes = splitReleaseNotes(body)
  assert.ok(notes.zh.includes('### 新增功能'))
  assert.ok(notes.zh.includes('- 修复启动问题'))
  assert.ok(!notes.zh.includes('This release candidate'))
  assert.ok(!notes.zh.includes('[中文]'))
  assert.ok(notes.en.startsWith('### New Features'))
  assert.ok(notes.en.includes('This release candidate summarizes'))
  assert.ok(notes.en.includes('### Bug Fixes'))
  assert.ok(notes.en.includes('**startup** & shutdown'))
  assert.ok(!notes.en.includes('<h3'))
  assert.deepEqual(splitReleaseNotes(''), {})
  const onlyZh = splitReleaseNotes('<h3 id="cn-v1.0.0">新增功能</h3>\n- 中文内容')
  assert.ok(onlyZh.zh.includes('中文内容'))
  assert.equal(onlyZh.en, undefined)
  const plain = splitReleaseNotes('Plain English notes with no heading')
  assert.equal(plain.en, 'Plain English notes with no heading')
  const plainZh = splitReleaseNotes('<h3 id="cn-v1.0.0">修复</h3>\n- 内容')
  assert.equal(typeof plainZh.zh, 'string')

  // --- API mapping and safety ------------------------------------------------
  const release = releaseFromApi({
    tag_name: 'dsh-v0.4.0-rc.1',
    name: 'DeepSeek Harness 0.4.0-rc.1',
    published_at: '2026-12-26T16:14:27Z',
    prerelease: true,
    html_url: 'https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.4.0-rc.1',
    body,
  })
  assert.equal(release.tag, 'dsh-v0.4.0-rc.1')
  assert.equal(release.version, '0.4.0-rc.1')
  assert.equal(release.prerelease, true)
  assert.equal(release.htmlUrl, 'https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.4.0-rc.1')
  assert.ok(release.notes.zh && release.notes.en)
  const unsafe = releaseFromApi({
    tag_name: 'dsh-v0.4.0-alpha.3',
    published_at: '2026-12-20T00:00:00Z',
    html_url: 'javascript:alert(1)',
    body: '### Notes\n- Only English',
  })
  assert.equal(unsafe.htmlUrl, 'https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.4.0-alpha.3')
  assert.equal(releaseFromApi({ tag_name: '', published_at: '2026-01-01T00:00:00Z' }), null)
  assert.equal(releaseFromApi({ tag_name: 'x', published_at: 'not a date' }), null)
  assert.equal(normalizeCachedRelease({ tag: 'bad', publishedAt: 'x' }), null)

  const annotated = annotateReleases([
    { tag: 'dsh-v0.4.0-rc.2', version: '0.4.0-rc.2' },
    { tag: 'dsh-v0.4.0-rc.1', version: '0.4.0-rc.1' },
    { tag: 'dsh-v0.4.0-alpha.3', version: '0.4.0-alpha.3' },
  ], '0.4.0-rc.1')
  assert.deepEqual(annotated.map((item) => [item.tag, item.current, item.newer]), [
    ['dsh-v0.4.0-rc.2', false, true],
    ['dsh-v0.4.0-rc.1', true, false],
    ['dsh-v0.4.0-alpha.3', false, false],
  ])
  const sorted = sortReleases([
    { version: '0.4.0-alpha.3', publishedAt: '2026-12-20T00:00:00.000Z' },
    { version: '0.4.0-rc.1', publishedAt: '2026-12-26T00:00:00.000Z' },
  ])
  assert.equal(sorted[0].version, '0.4.0-rc.1')

  // --- installed version detection ------------------------------------------
  const appResources = join(home, 'app-resources')
  mkdirSync(join(appResources, 'app.asar'), { recursive: true })
  writeFileSync(join(appResources, 'app.asar', 'package.json'), JSON.stringify({
    name: '@deepseek-ai/dsh-desktop',
    version: '0.4.0-rc.1',
    dshBuildCommit: 'ffc697bec91f2534da31a64de8202ae0f2deae60',
  }))
  assert.deepEqual(detectInstalledVersion({ resourcesPath: appResources, argv: [], execPath: '' }), {
    version: '0.4.0-rc.1',
    commit: 'ffc697bec91f2534da31a64de8202ae0f2deae60',
    source: 'resourcesPath',
  })
  const missing = detectInstalledVersion({ packageFile: join(home, 'missing.json'), resourcesPath: join(home, 'none'), argv: [], execPath: join(home, 'bin', 'node.exe') })
  assert.deepEqual(missing, { version: null, commit: null, source: null })

  // --- service cache, TTL and refresh failure -------------------------------
  let fetchCalls = 0
  let failFetch = false
  const fetchImpl = async (url, init) => {
    fetchCalls += 1
    assert.equal(url, RELEASES_API_URL)
    assert.equal(init.headers['user-agent'], 'dsh-qols')
    if (failFetch) return { ok: false, status: 503, text: async () => '' }
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify([
        {
          tag_name: 'dsh-v0.4.0-rc.1',
          name: 'DeepSeek Harness 0.4.0-rc.1',
          published_at: '2026-12-26T16:14:27Z',
          prerelease: true,
          html_url: 'https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.4.0-rc.1',
          body,
        },
        {
          tag_name: 'dsh-v0.4.0-alpha.3',
          published_at: '2026-12-20T00:00:00Z',
          prerelease: true,
          body: '<h3 id="cn-v0.4.0-alpha.3">其他变更</h3>\n- 只中文',
        },
      ]),
    }
  }
  let clock = 1_798_000_000_000
  const serviceDir = join(home, 'release-service')
  const service = createReleaseNotesService({
    dir: serviceDir,
    packageFile: join(appResources, 'app.asar', 'package.json'),
    fetchImpl,
    now: () => clock,
    ttlMs: 1000,
  })
  const first = await service.getSnapshot()
  assert.equal(fetchCalls, 1)
  assert.equal(first.refreshed, true)
  assert.equal(first.fromCache, false)
  assert.equal(first.stale, false)
  assert.equal(first.installed.version, '0.4.0-rc.1')
  assert.equal(first.latest.tag, 'dsh-v0.4.0-rc.1')
  assert.deepEqual(first.releases.map((item) => [item.tag, item.current, item.newer]), [
    ['dsh-v0.4.0-rc.1', true, false],
    ['dsh-v0.4.0-alpha.3', false, false],
  ])
  assert.ok(first.releases[0].notes.en.includes('### New Features'))
  assert.equal(first.sourceUrl, RELEASES_SOURCE_URL)
  assert.equal(existsSync(service.cacheFile), true)
  const cached = JSON.parse(readFileSync(service.cacheFile, 'utf8'))
  assert.equal(cached.version, 1)
  assert.equal(cached.releases.length, 2)

  clock += 500
  const second = await service.getSnapshot()
  assert.equal(fetchCalls, 1)
  assert.equal(second.fromCache, true)
  assert.equal(second.refreshed, false)
  assert.equal(second.stale, false)

  clock += 1000
  const stale = await service.getSnapshot()
  assert.equal(fetchCalls, 1)
  assert.equal(stale.stale, true)
  assert.equal(stale.fromCache, true)

  failFetch = true
  const kept = await service.getSnapshot({ refresh: true })
  assert.equal(fetchCalls, 2)
  assert.equal(kept.refreshed, false)
  assert.equal(kept.fromCache, true)
  assert.ok(kept.refreshError.includes('HTTP 503'))
  assert.equal(kept.releases.length, 2)
  failFetch = false

  // An empty cache and a failed network fetch is a hard failure.
  const emptyService = createReleaseNotesService({
    dir: join(home, 'release-empty'),
    packageFile: join(appResources, 'app.asar', 'package.json'),
    fetchImpl: async () => ({ ok: false, status: 500, text: async () => '' }),
    now: () => clock,
  })
  await assert.rejects(() => emptyService.getSnapshot(), (error) => error.code === 'RELEASES_UNAVAILABLE')

  // Corrupt cache falls back to a fresh fetch.
  writeFileSync(service.cacheFile, '{broken')
  const repaired = await service.getSnapshot()
  assert.equal(fetchCalls, 3)
  assert.equal(repaired.refreshed, true)
  assert.equal(repaired.releases.length, 2)

  // Concurrent refreshes share one request.
  let slowCalls = 0
  let releaseSlow
  const slowService = createReleaseNotesService({
    dir: join(home, 'release-slow'),
    packageFile: join(appResources, 'app.asar', 'package.json'),
    fetchImpl: async () => {
      slowCalls += 1
      await new Promise((resolve) => { releaseSlow = resolve })
      return fetchImpl(RELEASES_API_URL, { headers: { 'user-agent': 'dsh-qols' } })
    },
    now: () => clock,
  })
  const one = slowService.getSnapshot({ refresh: true })
  const two = slowService.getSnapshot({ refresh: true })
  await new Promise((resolve) => setTimeout(resolve, 0))
  releaseSlow()
  const [snapshotOne, snapshotTwo] = await Promise.all([one, two])
  assert.equal(slowCalls, 1)
  assert.equal(snapshotOne.releases.length, 2)
  assert.equal(snapshotTwo.releases.length, 2)

  // --- route registration, method guard and health --------------------------
  const routes = new Map()
  const ctx = {
    effect(factory) { factory(); return () => {} },
    webServer: { register(route) { routes.set(route.path, route); return () => {} } },
  }
  feature.register(ctx)
  health.recordRegistration('releases', null)
  const route = routes.get(RELEASES_ROUTE)
  assert.ok(route, 'releases route was not registered')
  assert.equal(RELEASES_ROUTE, '/api/dsh-qols/releases/notes')
  assert.equal(route.kind, 'exact')

  async function call(method, url = RELEASES_ROUTE) {
    const state = { status: 0, headers: null, body: null }
    const res = {
      writeHead(status, headers) { state.status = status; state.headers = headers },
      end(body) { state.body = body ?? null },
    }
    await route.handler({ method, url }, res)
    return state
  }
  const post = await call('POST')
  assert.equal(post.status, 405)
  assert.equal(post.headers.allow, 'GET')

  const originalFetch = globalThis.fetch
  let routeFetchCalls = 0
  globalThis.fetch = async (url, init) => {
    routeFetchCalls += 1
    assert.equal(url, RELEASES_API_URL)
    return fetchImpl(url, init)
  }
  try {
    const response = await call('GET', `${RELEASES_ROUTE}?refresh=1`)
    assert.equal(response.status, 200)
    assert.equal(response.headers['content-type'], 'application/json; charset=utf-8')
    const payload = JSON.parse(response.body)
    assert.equal(payload.ok, true)
    assert.equal(payload.releases.length, 2)
    assert.equal(routeFetchCalls, 1)
    assert.ok(existsSync(qolsStorage('releases/cache.json')))
    const healthRow = health.diagnostics([{ id: 'releases' }])[0]
    assert.equal(healthRow.ok, true)
    assert.ok(healthRow.detail.includes('cached releases'))

    globalThis.fetch = async () => ({ ok: false, status: 500, text: async () => '' })
    rmSync(qolsStorage('releases/cache.json'), { force: true })
    const failure = await call('GET')
    assert.equal(failure.status, 502)
    const errorPayload = JSON.parse(failure.body)
    assert.equal(errorPayload.ok, false)
    assert.ok(errorPayload.error.includes('HTTP 500'))
  } finally {
    globalThis.fetch = originalFetch
  }

  writeFileSync(qolsStorage('releases/cache.json'), '{not json')
  const degraded = health.diagnostics([{ id: 'releases' }])[0]
  assert.equal(degraded.ok, false)
  assert.equal(degraded.state, 'degraded')

  console.log('QOLS RELEASES TESTS PASSED')
  console.log('- release bodies split into zh/en markdown without HTML tags')
  console.log('- version tags compare semver and flag current/newer releases')
  console.log('- cache answers without network, TTL marks stale, refresh failure keeps cache')
  console.log('- GET route fetches/caches, rejects POST with 405 and reports health')
} finally {
  rmSync(home, { recursive: true, force: true })
}