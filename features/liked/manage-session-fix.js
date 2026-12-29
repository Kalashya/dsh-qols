/**
 * Repair dsh-manage-session's client locale fallback in an installed profile.
 *
 * dsh-manage-session 2.x renders most of its UI without a `t` prop and falls
 * back to its built-in Chinese dictionary whenever no translator is passed.
 * The repair binds an active DSH locale translator in apply() and makes both
 * translate helpers use that binding instead of jumping straight to Chinese.
 *
 * The fix is idempotent, validates its anchors before writing, keeps a backup
 * under <DSH_HOME>/storages/qols/backups/manage-session and can be run directly:
 *   node features/liked/manage-session-fix.js [--dry-run] [--profile-dir <dir>]
 */

import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { dshHome, messageOf, qolsStorage, writeAtomic } from '../util.js'

export const MANAGE_SESSION_NAME = 'dsh-manage-session'
export const MANAGE_SESSION_FIX_MARKER = '/* qols:manage-session-locale-fix v1 */'
export const MANAGE_SESSION_FIX_VERSION = 1

const CLIENT_RELATIVE = join('lib', 'client.js')
const PROFILE_NAME = /^[A-Za-z0-9._-]+$/

function repairError(message, code) {
  const error = new Error(message)
  error.code = code
  return error
}

function pluginRoot() {
  return resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
}

function samePath(left, right) {
  try {
    return realpathSync(left) === realpathSync(right)
  } catch {
    return false
  }
}

function profileCandidates(options) {
  if (typeof options.profileDir === 'string' && options.profileDir.trim() !== '') {
    const dir = resolve(options.profileDir)
    return [{ name: basename(dir), dir, current: true, explicit: true }]
  }
  const home = typeof options.dshHome === 'string' && options.dshHome.trim() !== '' ? options.dshHome : dshHome()
  const profilesRoot = join(home, 'profiles')
  let names = []
  try {
    names = readdirSync(profilesRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
      .map((entry) => entry.name)
      .filter((name) => PROFILE_NAME.test(name))
  } catch (error) {
    throw repairError(`cannot read DSH profiles at ${profilesRoot}: ${messageOf(error)}`, 'NOT_FOUND')
  }
  const root = pluginRoot()
  return names
    .map((name) => {
      const dir = join(profilesRoot, name)
      const current = samePath(join(dir, 'node_modules', 'dsh-qols'), root)
      return { name, dir, current }
    })
    .sort((left, right) => {
      if (left.current !== right.current) return left.current ? -1 : 1
      if (left.name === 'desktop') return -1
      if (right.name === 'desktop') return 1
      return left.name.localeCompare(right.name)
    })
}

function installedClient(options) {
  const candidates = profileCandidates(options)
  for (const candidate of candidates) {
    const packageDir = join(candidate.dir, 'node_modules', MANAGE_SESSION_NAME)
    const clientPath = join(packageDir, CLIENT_RELATIVE)
    let isFile = false
    try {
      isFile = statSync(clientPath).isFile()
    } catch {}
    if (!isFile) continue
    let version = 'unknown'
    try {
      const pkg = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'))
      if (pkg !== null && typeof pkg === 'object' && typeof pkg.version === 'string' && pkg.version !== '') version = pkg.version
    } catch {}
    return { clientPath, packageDir, profile: candidate.name, profileDir: candidate.dir, version, current: candidate.current }
  }
  const home = typeof options.dshHome === 'string' && options.dshHome.trim() !== '' ? options.dshHome : dshHome()
  throw repairError(`installed ${MANAGE_SESSION_NAME} client bundle was not found in any DSH profile under ${join(home, 'profiles')}`, 'NOT_FOUND')
}

function replaceOnce(source, pattern, replacement, label) {
  let count = 0
  const next = source.replace(pattern, (...args) => {
    count += 1
    return typeof replacement === 'function' ? replacement(...args) : replacement
  })
  if (count !== 1) {
    throw repairError(`unsupported ${MANAGE_SESSION_NAME} client bundle: expected one ${label} anchor, found ${count}`, 'UNSUPPORTED')
  }
  return next
}

/** Pure source transform; exported so tests can cover old and unsupported bundles. */
export function patchManageSessionSource(source) {
  if (typeof source !== 'string' || source.trim() === '') {
    throw repairError('empty dsh-manage-session client bundle', 'UNSUPPORTED')
  }
  if (source.includes(MANAGE_SESSION_FIX_MARKER)) return { changed: false, text: source }
  let next = replaceOnce(
    source,
    /function translate\(t, key, params\) \{\s*if \(t !== void 0\) try \{\s*const hit = t\(key, params\);\s*if \(typeof hit === "string" && hit !== "" && hit !== key\) return hit;\s*\} catch \{\}\s*return format\(zh\$1\[key\] \?\? key, params\);\s*\}/u,
    [
      MANAGE_SESSION_FIX_MARKER,
      'let __qolsActiveLocaleT = void 0;',
      'function translate(t, key, params) {',
      '\tconst tr = t ?? __qolsActiveLocaleT;',
      '\tif (tr !== void 0) try {',
      '\t\tconst hit = tr(key, params);',
      '\t\tif (typeof hit === "string" && hit !== "" && hit !== key) return hit;',
      '\t} catch {}',
      '\treturn format(zh$1[key] ?? key, params);',
      '}',
    ].join('\n'),
    'translate()',
  )
  next = replaceOnce(
    next,
    /function translate\$1\(locale, key, params\) \{\s*const raw = locale\?\.\(key, params\);/u,
    [
      'function translate$1(locale, key, params) {',
      '\tconst tr = locale ?? __qolsActiveLocaleT;',
      '\tconst raw = tr?.(key, params);',
    ].join('\n'),
    'translate$1()',
  )
  next = replaceOnce(
    next,
    /const locale = ctx\.get\("locale"\);\s*if \(locale !== void 0 && typeof locale\.register === "function"\) ctx\.effect\(\(\) => locale\.register\(NS, registeredDictionaries\), "dsh-manage-session: dictionaries"\);/u,
    [
      'const locale = ctx.get("locale");',
      '\t\t\t__qolsActiveLocaleT = typeof locale?.bind === "function" ? locale.bind(NS) : void 0;',
      '\t\t\tif (locale !== void 0 && typeof locale.register === "function") ctx.effect(() => locale.register(NS, registeredDictionaries), "dsh-manage-session: dictionaries");',
    ].join('\n'),
    'apply() locale binding',
  )
  if ((next.match(/__qolsActiveLocaleT/gu) ?? []).length !== 4) {
    throw repairError('unsupported dsh-manage-session client bundle: patch verification failed', 'UNSUPPORTED')
  }
  try {
    // Compile-only syntax check: the browser bundle is classic script text.
    new Function(next)
  } catch (error) {
    throw repairError(`patched dsh-manage-session client bundle is not valid JavaScript: ${messageOf(error)}`, 'UNSUPPORTED')
  }
  return { changed: true, text: next }
}

function saveBackup(original, version, options) {
  const dir = typeof options.backupDir === 'string' && options.backupDir.trim() !== ''
    ? resolve(options.backupDir)
    : join(qolsStorage('backups'), 'manage-session')
  const stamp = new Date().toISOString().replace(/[:.]/gu, '-')
  const suffix = randomBytes(3).toString('hex')
  const file = join(dir, `${MANAGE_SESSION_NAME}-${version}-${stamp}-${suffix}.js`)
  writeAtomic(file, original)
  return file
}

/** Locate, validate and patch the installed client bundle. Idempotent. */
export function repairManageSession(options = {}) {
  const target = installedClient(options)
  const original = readFileSync(target.clientPath, 'utf8')
  const hasBom = original.charCodeAt(0) === 0xFEFF
  const source = hasBom ? original.slice(1) : original
  const patched = patchManageSessionSource(source)
  const base = {
    ok: true,
    plugin: MANAGE_SESSION_NAME,
    profile: target.profile,
    version: target.version,
    clientPath: target.clientPath,
    changed: patched.changed,
    alreadyFixed: !patched.changed,
    restartRequired: patched.changed,
  }
  if (!patched.changed) return base
  if (options.dryRun === true) return { ...base, dryRun: true, backupPath: null }
  const backupPath = options.backup === false ? null : saveBackup(original, target.version, options)
  writeAtomic(target.clientPath, (hasBom ? '\uFEFF' : '') + patched.text)
  return { ...base, backupPath }
}

function parseCli(argv) {
  const options = {}
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--dry-run') options.dryRun = true
    else if (arg === '--no-backup') options.backup = false
    else if (arg === '--profile-dir' && typeof argv[index + 1] === 'string') { options.profileDir = argv[index + 1]; index += 1 }
    else if (arg === '--dsh-home' && typeof argv[index + 1] === 'string') { options.dshHome = argv[index + 1]; index += 1 }
    else if (arg === '--backup-dir' && typeof argv[index + 1] === 'string') { options.backupDir = argv[index + 1]; index += 1 }
    else if (arg === '--help' || arg === '-h') options.help = true
    else if (arg !== '') throw repairError(`unknown argument: ${arg}`, 'ARGUMENT')
  }
  return options
}

const direct = (() => {
  const entry = process.argv[1]
  if (typeof entry !== 'string' || entry === '') return false
  try {
    return pathToFileURL(resolve(entry)).href === import.meta.url
  } catch {
    return false
  }
})()

if (direct) {
  try {
    const options = parseCli(process.argv.slice(2))
    if (options.help === true) {
      console.log('Usage: node features/liked/manage-session-fix.js [--dry-run] [--profile-dir <dir>] [--dsh-home <dir>] [--backup-dir <dir>] [--no-backup]')
    } else {
      const result = repairManageSession(options)
      console.log(JSON.stringify(result, null, 2))
    }
  } catch (error) {
    console.error(`[qols] could not repair ${MANAGE_SESSION_NAME}: ${messageOf(error)}`)
    process.exitCode = 1
  }
}
