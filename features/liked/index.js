/**
 * Liked plugins host: install, update, toggle and remove the curated plugin set
 * through the running profile's own pluginManager service — the same host
 * operations the Plugins page and plugin_manager tool use. Nothing here calls
 * DSH Market routes or spawns pnpm directly, so every liked plugin works without
 * dshmarket being installed.
 */

import { json, messageOf, readJsonBody } from '../util.js'
import { MANAGE_SESSION_NAME, repairManageSession } from './manage-session-fix.js'

export const LIKED_BUNDLES = [
  'billion-context',
  'dsh-better-sidebar',
  'dsh-windows-mcp',
  'dsh-manage-session',
  'dshmarket',
]

export const LIKED_ROUTES = {
  status: '/api/dsh-qols/liked/status',
  updates: '/api/dsh-qols/liked/updates',
  install: '/api/dsh-qols/liked/install',
  update: '/api/dsh-qols/liked/update',
  toggle: '/api/dsh-qols/liked/toggle',
  remove: '/api/dsh-qols/liked/remove',
  repair: '/api/dsh-qols/liked/repair',
}

const VERSION = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/
const NAME_SET = new Set(LIKED_BUNDLES)

let managerLookup = () => undefined
let mutationsDisabled = false

function managerAvailable() {
  const manager = managerLookup()
  return manager !== null && typeof manager === 'object' && typeof manager.listBundles === 'function'
}

/** Diagnostics reads this: the feature works only with the host pluginManager service. */
export function updateState() {
  if (mutationsDisabled) {
    return { ok: false, detail: 'plugin changes are disabled in the plugin configuration' }
  }
  return managerAvailable()
    ? { ok: true, detail: 'plugin manager routes registered' }
    : { ok: false, detail: 'the host exposes no pluginManager service, so liked plugins cannot be managed' }
}

export const feature = {
  id: 'liked',
  register(ctx, runtime = {}) {
    registerRoutes(ctx, { mutationsEnabled: runtime.updatesEnabled !== false })
  },
}

export function registerRoutes(ctx, overrides = {}) {
  const getManager = () => {
    if (overrides.pluginManager !== undefined) return overrides.pluginManager
    return typeof ctx.get === 'function' ? ctx.get('pluginManager') : undefined
  }
  const mutationsEnabled = overrides.updatesEnabled !== undefined
    ? overrides.updatesEnabled !== false
    : overrides.mutationsEnabled !== false
  managerLookup = getManager
  mutationsDisabled = !mutationsEnabled

  const routes = {
    [LIKED_ROUTES.status]: { method: 'GET', handler: statusRoute },
    [LIKED_ROUTES.updates]: { method: 'GET', handler: updatesRoute },
    [LIKED_ROUTES.install]: { method: 'POST', handler: installRoute },
    [LIKED_ROUTES.update]: { method: 'POST', handler: updateRoute },
    [LIKED_ROUTES.toggle]: { method: 'POST', handler: toggleRoute },
    [LIKED_ROUTES.remove]: { method: 'POST', handler: removeRoute },
    [LIKED_ROUTES.repair]: { method: 'POST', handler: repairRoute },
  }

  for (const [path, route] of Object.entries(routes)) {
    const handler = async (req, res) => {
      if (req.method !== route.method) {
        res.writeHead(405, { allow: route.method })
        res.end()
        return
      }
      try {
        await route.handler(req, res, getManager, mutationsEnabled, overrides)
      } catch (error) {
        json(res, 502, { ok: false, error: errorText(error) })
      }
    }
    try {
      ctx.effect(() => ctx.webServer.register({ kind: 'exact', path, handler }), `qols: liked ${path}`)
    } catch (error) {
      console.log(`[qols] could not register ${path}: ${messageOf(error)}`)
      throw error
    }
  }
}

function errorText(error) {
  if (error === null || typeof error !== 'object') return String(error ?? 'unknown error')
  const code = typeof error.code === 'string' ? error.code : ''
  const detail = typeof error.diagnostic === 'string' ? error.diagnostic : ''
  const reason = typeof error.reason === 'string' ? error.reason : ''
  const message = typeof error.message === 'string' ? error.message : ''
  return [code, detail || reason || message].filter(Boolean).join(': ') || 'plugin manager operation failed'
}

function requireManager(res, getManager) {
  const manager = getManager()
  if (manager === null || typeof manager !== 'object' || typeof manager.listBundles !== 'function') {
    json(res, 503, { ok: false, error: 'the host exposes no pluginManager service, so liked plugins cannot be managed' })
    return null
  }
  return manager
}

function requireMutations(res, mutationsEnabled) {
  if (mutationsEnabled) return true
  json(res, 403, { ok: false, error: 'liked plugin changes are disabled in the plugin configuration' })
  return false
}

async function readBody(req, res) {
  try {
    return await readJsonBody(req)
  } catch (error) {
    json(res, 400, { ok: false, error: messageOf(error) })
    return null
  }
}

function validName(value) {
  return typeof value === 'string' && NAME_SET.has(value)
}

function changeOutcome(result) {
  if (result === null || typeof result !== 'object') {
    return { status: 502, payload: { ok: false, error: 'plugin manager returned no result' } }
  }
  const application = typeof result.application === 'string' ? result.application : 'failed'
  if (application === 'failed' || application === 'cancelled') {
    const payload = {
      ok: false,
      changed: result.changed === true,
      application,
      error: errorText(result.error),
    }
    if (Array.isArray(result.pendingBuilds) && result.pendingBuilds.length > 0) payload.pendingBuilds = result.pendingBuilds
    return { status: application === 'cancelled' ? 409 : 500, payload }
  }
  const payload = {
    ok: true,
    changed: result.changed === true,
    application,
    restart: application === 'restart-required' || application === 'overridden',
  }
  if (Array.isArray(result.pendingBuilds) && result.pendingBuilds.length > 0) payload.pendingBuilds = result.pendingBuilds
  return { status: 200, payload }
}

function replyChange(res, result, extra = {}) {
  const { status, payload } = changeOutcome(result)
  json(res, status, { ...payload, ...extra })
}

async function statusRoute(req, res, getManager) {
  const manager = requireManager(res, getManager)
  if (manager === null) return
  const bundles = await manager.listBundles({ names: LIKED_BUNDLES })
  const installed = {}
  const activation = {}
  for (const bundle of Array.isArray(bundles) ? bundles : []) {
    if (bundle === null || typeof bundle !== 'object' || !validName(bundle.name)) continue
    if (bundle.installed !== true) continue
    installed[bundle.name] = typeof bundle.version === 'string' ? bundle.version : ''
    activation[bundle.name] = { state: bundle.enabled === false ? 'disabled' : 'live' }
  }
  json(res, 200, { ok: true, installed, activation })
}

async function updatesRoute(req, res, getManager) {
  const manager = requireManager(res, getManager)
  if (manager === null) return
  const bundles = await manager.listBundles({ names: LIKED_BUNDLES })
  const updates = {}
  const errors = {}
  await Promise.all((Array.isArray(bundles) ? bundles : []).map(async (bundle) => {
    if (bundle === null || typeof bundle !== 'object' || !validName(bundle.name)) return
    if (bundle.installed !== true || bundle.update !== 'registry') return
    if (typeof manager.listVersions !== 'function') return
    try {
      const list = await manager.listVersions(bundle.name)
      if (list === null || typeof list !== 'object') return
      if (list.status !== 'listed') {
        if (list.problem !== 'not-updatable') errors[bundle.name] = [list.problem, errorText(list)].filter(Boolean).join(': ')
        return
      }
      const candidate = (Array.isArray(list.versions) ? list.versions : [])
        .find((version) => version !== null && typeof version === 'object'
          && typeof version.version === 'string'
          && version.bundle !== false
          && version.incompatible === undefined
          && version.prerelease !== true)
      if (candidate === undefined) return
      updates[bundle.name] = {
        current: typeof list.installed === 'string' ? list.installed : (typeof bundle.version === 'string' ? bundle.version : ''),
        latest: candidate.version,
        updateAvailable: true,
      }
    } catch (error) {
      errors[bundle.name] = errorText(error)
    }
  }))
  if (Object.keys(updates).length === 0 && Object.keys(errors).length > 0) {
    json(res, 502, { ok: false, error: Object.values(errors)[0] })
    return
  }
  json(res, 200, { ok: true, updates, errors })
}

async function installRoute(req, res, getManager, mutationsEnabled) {
  if (!requireMutations(res, mutationsEnabled)) return
  const body = await readBody(req, res)
  if (body === null) return
  if (!validName(body.name)) {
    json(res, 400, { ok: false, error: 'unknown liked plugin: ' + String(body.name ?? '') })
    return
  }
  const manager = requireManager(res, getManager)
  if (manager === null) return
  const result = await manager.installBundle(body.name, { enabled: true, saveExact: true })
  replyChange(res, result)
}

async function updateRoute(req, res, getManager, mutationsEnabled) {
  if (!requireMutations(res, mutationsEnabled)) return
  const body = await readBody(req, res)
  if (body === null) return
  if (!validName(body.name)) {
    json(res, 400, { ok: false, error: 'unknown liked plugin: ' + String(body.name ?? '') })
    return
  }
  const version = typeof body.version === 'string' ? body.version.trim() : ''
  if (version.length > 64 || !VERSION.test(version)) {
    json(res, 400, { ok: false, error: 'a valid plugin version is required' })
    return
  }
  const manager = requireManager(res, getManager)
  if (manager === null) return
  const result = await manager.updateBundle(body.name, version)
  const outcome = result !== null && typeof result === 'object' ? result.result : undefined
  replyChange(res, outcome, {
    ...(result !== null && typeof result === 'object' && typeof result.from === 'string' ? { from: result.from } : {}),
    ...(result !== null && typeof result === 'object' && typeof result.to === 'string' ? { to: result.to } : {}),
    ...(result !== null && typeof result === 'object' && typeof result.step === 'string' ? { step: result.step } : {}),
  })
}

async function toggleRoute(req, res, getManager, mutationsEnabled) {
  if (!requireMutations(res, mutationsEnabled)) return
  const body = await readBody(req, res)
  if (body === null) return
  if (!validName(body.name)) {
    json(res, 400, { ok: false, error: 'unknown liked plugin: ' + String(body.name ?? '') })
    return
  }
  if (typeof body.enabled !== 'boolean') {
    json(res, 400, { ok: false, error: 'enabled must be a boolean' })
    return
  }
  const manager = requireManager(res, getManager)
  if (manager === null) return
  const result = await manager.setBundleEnabled(body.name, body.enabled)
  replyChange(res, result)
}

async function removeRoute(req, res, getManager, mutationsEnabled) {
  if (!requireMutations(res, mutationsEnabled)) return
  const body = await readBody(req, res)
  if (body === null) return
  if (!validName(body.name)) {
    json(res, 400, { ok: false, error: 'unknown liked plugin: ' + String(body.name ?? '') })
    return
  }
  const manager = requireManager(res, getManager)
  if (manager === null) return
  const result = await manager.removeBundle(body.name)
  replyChange(res, result)
}

/**
 * Repair the installed dsh-manage-session client locale fallback. This is a
 * local file repair gated by the same mutations switch as plugin changes; it
 * never goes through pluginManager and never touches other plugins.
 */
async function repairRoute(req, res, getManager, mutationsEnabled, overrides = {}) {
  if (!requireMutations(res, mutationsEnabled)) return
  const body = await readBody(req, res)
  if (body === null) return
  if (body.name !== MANAGE_SESSION_NAME) {
    json(res, 400, { ok: false, error: 'the repair route only supports ' + MANAGE_SESSION_NAME })
    return
  }
  const repair = typeof overrides.repair === 'function' ? overrides.repair : repairManageSession
  try {
    const result = await repair()
    json(res, 200, {
      ok: true,
      ...result,
      restart: result?.changed === true,
      restartRequired: result?.changed === true,
    })
  } catch (error) {
    const code = error !== null && typeof error === 'object' && typeof error.code === 'string' ? error.code : ''
    const status = code === 'NOT_FOUND' ? 404 : code === 'UNSUPPORTED' ? 422 : code === 'ARGUMENT' ? 400 : 500
    json(res, status, { ok: false, error: messageOf(error) })
  }
}
