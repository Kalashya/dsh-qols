/**
 * Host tests for the Liked plugins feature. The DSH pluginManager service is
 * stubbed: these tests check the route contracts, validation, result mapping and
 * that no DSH Market HTTP route is involved.
 */

import assert from 'node:assert/strict'
import { Readable } from 'node:stream'

import { LIKED_BUNDLES, LIKED_ROUTES, feature, registerRoutes, updateState } from '../features/liked/index.js'

function response() {
  return {
    status: 0,
    headers: null,
    body: '',
    writeHead(status, headers) {
      this.status = status
      this.headers = headers ?? null
    },
    end(body = '') {
      this.body = String(body)
    },
  }
}

function request(method, payload) {
  const req = Readable.from(payload === undefined ? [] : [Buffer.from(JSON.stringify(payload))])
  req.method = method
  req.url = ''
  return req
}

function ctxFor(manager) {
  const routes = new Map()
  const ctx = {
    webServer: {
      register(route) {
        routes.set(route.path, route)
        return () => {}
      },
    },
    effect(fn) {
      fn()
    },
    get(name) {
      return name === 'pluginManager' ? manager : undefined
    },
  }
  return { ctx, routes }
}

function managerStub(overrides = {}) {
  const calls = []
  const manager = {
    calls,
    async listBundles(options) {
      calls.push({ method: 'listBundles', options })
      return [
        { name: 'billion-context', installed: true, enabled: true, version: '1.2.3', update: 'registry' },
        { name: 'dsh-better-sidebar', installed: true, enabled: true, version: '0.1.0', update: 'path' },
        { name: 'dsh-windows-mcp', installed: true, enabled: false, version: '0.2.24', update: 'registry' },
        { name: 'dsh-manage-session', installed: true, enabled: true, version: '2.1.69', update: 'registry' },
        { name: 'dshmarket', installed: true, enabled: true, version: '1.0.0', update: 'registry' },
        { name: 'ignored-plugin', installed: true, enabled: true, version: '9.9.9', update: 'registry' },
      ]
    },
    async listVersions(name) {
      calls.push({ method: 'listVersions', name })
      if (name === 'dshmarket') return { status: 'refused', problem: 'network', reason: 'registry unreachable', attempts: [] }
      return {
        status: 'listed',
        installed: '1.2.3',
        registry: 'https://registry.npmjs.org/',
        attempts: [],
        versions: [
          { version: '2.1.0-beta', tags: [], prerelease: true, bundle: true },
          { version: '2.0.0', tags: ['latest'], prerelease: false, bundle: true },
          { version: '1.9.0', tags: [], prerelease: false, bundle: true, incompatible: { name, version: '1.9.0', runtimeVersion: '0.4.0-rc.1', requirements: {} } },
        ],
        omitted: 0,
      }
    },
    async installBundle(spec, options) {
      calls.push({ method: 'installBundle', spec, options })
      return { changed: true, application: 'restart-required', stage: 'install', target: spec, enabled: true }
    },
    async updateBundle(name, version) {
      calls.push({ method: 'updateBundle', name, version })
      return {
        from: '1.2.3', to: version, step: 'install',
        result: { changed: true, application: 'restart-required', stage: 'install', target: name },
      }
    },
    async setBundleEnabled(name, enabled) {
      calls.push({ method: 'setBundleEnabled', name, enabled })
      return { changed: true, application: 'applied', stage: 'enable', target: name, enabled }
    },
    async removeBundle(name) {
      calls.push({ method: 'removeBundle', name })
      return { changed: true, application: 'restart-required', stage: 'remove', target: name }
    },
    ...overrides,
  }
  return manager
}

async function call(routes, path, method, payload) {
  const route = routes.get(path)
  if (route === undefined) throw new Error('route missing: ' + path)
  const res = response()
  await route.handler(request(method, payload), res)
  return { status: res.status, headers: res.headers, body: res.body === '' ? null : JSON.parse(res.body) }
}

/* ---- routes and status --------------------------------------------------- */

{
  const manager = managerStub()
  const { ctx, routes } = ctxFor(manager)
  registerRoutes(ctx)
  assert.deepEqual([...routes.keys()].sort(), Object.values(LIKED_ROUTES).sort(), 'every liked route is exact and registered')
  assert.equal(updateState().ok, true, 'a present pluginManager is healthy')
  assert.deepEqual(LIKED_BUNDLES, ['billion-context', 'dsh-better-sidebar', 'dsh-windows-mcp', 'dsh-manage-session', 'dshmarket'])

  const status = await call(routes, LIKED_ROUTES.status, 'GET')
  assert.equal(status.status, 200)
  assert.equal(status.body.ok, true)
  assert.equal(status.body.installed['billion-context'], '1.2.3')
  assert.equal(status.body.installed['dsh-better-sidebar'], '0.1.0')
  assert.equal(status.body.installed['ignored-plugin'], undefined, 'non-liked bundles are filtered out')
  assert.deepEqual(status.body.activation['dsh-windows-mcp'], { state: 'disabled' })
  assert.deepEqual(status.body.activation['billion-context'], { state: 'live' })
  assert.ok(manager.calls.some((entry) => entry.method === 'listBundles' && entry.options?.names?.includes('dshmarket')))
}

/* ---- manual update check uses pluginManager.listVersions ------------------ */

{
  const manager = managerStub()
  const { ctx, routes } = ctxFor(manager)
  registerRoutes(ctx)
  const updates = await call(routes, LIKED_ROUTES.updates, 'GET')
  assert.equal(updates.status, 200)
  assert.equal(updates.body.ok, true)
  assert.deepEqual(updates.body.updates['billion-context'], { current: '1.2.3', latest: '2.0.0', updateAvailable: true })
  assert.equal(updates.body.updates['dsh-windows-mcp']?.latest, '2.0.0')
  assert.equal(updates.body.updates['dsh-better-sidebar'], undefined, 'non-registry bundles are not checked')
  assert.match(updates.body.errors.dshmarket, /network/iu)
  assert.ok(manager.calls.some((entry) => entry.method === 'listVersions' && entry.name === 'billion-context'))
  assert.equal(manager.calls.some((entry) => entry.method === 'listVersions' && entry.name === 'dsh-better-sidebar'), false)
}

/* ---- mutations go through pluginManager, not DSH Market ------------------- */

{
  const manager = managerStub()
  const { ctx, routes } = ctxFor(manager)
  registerRoutes(ctx)

  const installed = await call(routes, LIKED_ROUTES.install, 'POST', { name: 'dsh-better-sidebar' })
  assert.equal(installed.status, 200)
  assert.equal(installed.body.application, 'restart-required')
  assert.equal(installed.body.restart, true)
  assert.deepEqual(manager.calls.find((entry) => entry.method === 'installBundle'), {
    method: 'installBundle', spec: 'dsh-better-sidebar', options: { enabled: true, saveExact: true },
  })

  const updated = await call(routes, LIKED_ROUTES.update, 'POST', { name: 'dshmarket', version: '1.73.17' })
  assert.equal(updated.status, 200)
  assert.equal(updated.body.ok, true)
  assert.equal(updated.body.from, '1.2.3')
  assert.equal(updated.body.to, '1.73.17')
  assert.deepEqual(manager.calls.find((entry) => entry.method === 'updateBundle'), {
    method: 'updateBundle', name: 'dshmarket', version: '1.73.17',
  })

  const toggled = await call(routes, LIKED_ROUTES.toggle, 'POST', { name: 'billion-context', enabled: false })
  assert.equal(toggled.status, 200)
  assert.equal(toggled.body.application, 'applied')
  assert.equal(toggled.body.restart, false)
  assert.deepEqual(manager.calls.find((entry) => entry.method === 'setBundleEnabled'), {
    method: 'setBundleEnabled', name: 'billion-context', enabled: false,
  })

  const removed = await call(routes, LIKED_ROUTES.remove, 'POST', { name: 'dshmarket' })
  assert.equal(removed.status, 200)
  assert.equal(removed.body.restart, true)
  assert.deepEqual(manager.calls.find((entry) => entry.method === 'removeBundle'), { method: 'removeBundle', name: 'dshmarket' })
}

/* ---- validation, methods, failure mapping, config gate -------------------- */

{
  const manager = managerStub()
  const { ctx, routes } = ctxFor(manager)
  registerRoutes(ctx)

  const badName = await call(routes, LIKED_ROUTES.install, 'POST', { name: '../evil' })
  assert.equal(badName.status, 400)
  const badVersion = await call(routes, LIKED_ROUTES.update, 'POST', { name: 'dshmarket', version: '1.0.0; rm' })
  assert.equal(badVersion.status, 400)
  const badToggle = await call(routes, LIKED_ROUTES.toggle, 'POST', { name: 'dshmarket', enabled: 'yes' })
  assert.equal(badToggle.status, 400)
  assert.equal(manager.calls.length, 0, 'invalid input never reaches the plugin manager')

  const method = await call(routes, LIKED_ROUTES.install, 'GET')
  assert.equal(method.status, 405)
  assert.equal(method.headers?.allow, 'POST')
  const method2 = await call(routes, LIKED_ROUTES.status, 'POST')
  assert.equal(method2.status, 405)
  assert.equal(method2.headers?.allow, 'GET')
}

{
  const manager = managerStub({
    async installBundle() {
      return {
        changed: false, application: 'failed', stage: 'install', target: 'dsh-better-sidebar',
        error: { code: 'operation-error', diagnostic: 'pnpm failed' }, pendingBuilds: ['dsh-better-sidebar'],
      }
    },
  })
  const { ctx, routes } = ctxFor(manager)
  registerRoutes(ctx)
  const failed = await call(routes, LIKED_ROUTES.install, 'POST', { name: 'dsh-better-sidebar' })
  assert.equal(failed.status, 500)
  assert.equal(failed.body.ok, false)
  assert.match(failed.body.error, /pnpm failed/u)
  assert.deepEqual(failed.body.pendingBuilds, ['dsh-better-sidebar'])
}

{
  const manager = managerStub({ async removeBundle() { return null } })
  const { ctx, routes } = ctxFor(manager)
  registerRoutes(ctx)
  const failed = await call(routes, LIKED_ROUTES.remove, 'POST', { name: 'dsh-better-sidebar' })
  assert.equal(failed.status, 502)
}

{
  const { ctx, routes } = ctxFor(undefined)
  const { feature: featureModule } = await import('../features/liked/index.js')
  featureModule.register(ctx)
  assert.equal(updateState().ok, false)
  assert.match(updateState().detail, /pluginManager/u)
  const missing = await call(routes, LIKED_ROUTES.status, 'GET')
  assert.equal(missing.status, 503)
  assert.match(missing.body.error, /pluginManager/u)
}

{
  const manager = managerStub()
  const { ctx, routes } = ctxFor(manager)
  registerRoutes(ctx, { updatesEnabled: false })
  assert.equal(updateState().ok, false)
  assert.match(updateState().detail, /plugin configuration/u)
  const disabled = await call(routes, LIKED_ROUTES.install, 'POST', { name: 'dsh-better-sidebar' })
  assert.equal(disabled.status, 403)
  assert.equal(manager.calls.length, 0)
  const readOnly = await call(routes, LIKED_ROUTES.status, 'GET')
  assert.equal(readOnly.status, 200, 'status stays readable when mutations are off')
}

/* ---- updateBundle failure maps the inner ChangeResult --------------------- */

{
  const manager = managerStub({
    async updateBundle() {
      return {
        from: '1.0.0', to: '2.0.0', step: 'install',
        result: { changed: false, application: 'failed', stage: 'install', target: 'dshmarket', error: { code: 'operation-error', diagnostic: 'install failed' } },
      }
    },
  })
  const { ctx, routes } = ctxFor(manager)
  registerRoutes(ctx)
  const failed = await call(routes, LIKED_ROUTES.update, 'POST', { name: 'dshmarket', version: '2.0.0' })
  assert.equal(failed.status, 500)
  assert.match(failed.body.error, /install failed/u)
}

/* ---- registering the feature through the registry hook -------------------- */

{
  const manager = managerStub()
  const { ctx, routes } = ctxFor(manager)
  await feature.register(ctx, { updatesEnabled: true })
  assert.equal(routes.size, Object.values(LIKED_ROUTES).length)
  assert.equal(updateState().ok, true)
}

/* ---- Manage Session locale repair route ---------------------------------- */

{
  const manager = managerStub()
  const { ctx, routes } = ctxFor(manager)
  let repairCalls = 0
  registerRoutes(ctx, {
    repair: async () => {
      repairCalls += 1
      return {
        plugin: 'dsh-manage-session',
        profile: 'desktop',
        version: '2.1.76',
        clientPath: 'C:/profile/node_modules/dsh-manage-session/lib/client.js',
        changed: true,
        alreadyFixed: false,
        restartRequired: true,
        backupPath: 'C:/backups/manage-session.js',
      }
    },
  })
  const repaired = await call(routes, LIKED_ROUTES.repair, 'POST', { name: 'dsh-manage-session' })
  assert.equal(repaired.status, 200)
  assert.equal(repaired.body.ok, true)
  assert.equal(repaired.body.changed, true)
  assert.equal(repaired.body.restart, true)
  assert.equal(repaired.body.restartRequired, true)
  assert.equal(repaired.body.version, '2.1.76')
  assert.equal(repaired.body.backupPath, 'C:/backups/manage-session.js')
  assert.equal(repairCalls, 1)
  assert.equal(manager.calls.length, 0, 'the local repair never calls pluginManager')

  const wrong = await call(routes, LIKED_ROUTES.repair, 'POST', { name: 'dshmarket' })
  assert.equal(wrong.status, 400)
  assert.match(wrong.body.error, /dsh-manage-session/u)
  assert.equal(repairCalls, 1, 'wrong names are rejected before repair runs')

  const method = await call(routes, LIKED_ROUTES.repair, 'GET')
  assert.equal(method.status, 405)
  assert.equal(method.headers?.allow, 'POST')
}

{
  const { ctx, routes } = ctxFor(managerStub())
  registerRoutes(ctx, {
    repair: async () => ({
      plugin: 'dsh-manage-session', changed: false, alreadyFixed: true, restartRequired: false,
    }),
  })
  const already = await call(routes, LIKED_ROUTES.repair, 'POST', { name: 'dsh-manage-session' })
  assert.equal(already.status, 200)
  assert.equal(already.body.changed, false)
  assert.equal(already.body.alreadyFixed, true)
  assert.equal(already.body.restart, false)
  assert.equal(already.body.restartRequired, false)
}

for (const [code, status] of [['NOT_FOUND', 404], ['UNSUPPORTED', 422], ['ARGUMENT', 400], ['EIO', 500]]) {
  const { ctx, routes } = ctxFor(managerStub())
  registerRoutes(ctx, {
    repair: async () => {
      const error = new Error('repair failure ' + code)
      error.code = code
      throw error
    },
  })
  const failed = await call(routes, LIKED_ROUTES.repair, 'POST', { name: 'dsh-manage-session' })
  assert.equal(failed.status, status, code + ' maps to ' + status)
  assert.equal(failed.body.ok, false)
  assert.match(failed.body.error, new RegExp(code, 'u'))
}

{
  const manager = managerStub()
  const { ctx, routes } = ctxFor(manager)
  let repairCalls = 0
  registerRoutes(ctx, { updatesEnabled: false, repair: async () => { repairCalls += 1; return { changed: true } } })
  const disabled = await call(routes, LIKED_ROUTES.repair, 'POST', { name: 'dsh-manage-session' })
  assert.equal(disabled.status, 403)
  assert.equal(repairCalls, 0)
  assert.equal(manager.calls.length, 0)
}

console.log('QOLS LIKED PLUGINS TESTS PASSED')
console.log('- status/updates and install/update/toggle/remove use pluginManager only')
console.log('- validation, methods, failed results, missing service and config gate are covered')
console.log('- Manage Session locale repair validation, result mapping and config gate are covered')
console.log('- no DSH Market route or direct pnpm spawn participates')
