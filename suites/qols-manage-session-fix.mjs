/**
 * Tests for the embedded dsh-manage-session locale repair: pure source
 * transform, active locale translation behavior and idempotent profile repair.
 */

import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  MANAGE_SESSION_FIX_MARKER,
  MANAGE_SESSION_NAME,
  patchManageSessionSource,
  repairManageSession,
} from '../features/liked/manage-session-fix.js'

const pluginRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

// Minimal classic-script bundle with the exact anchors the repair targets.
const FIXTURE = `window.__ModuleLoader__.load({
  id: "dsh-manage-session",
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
    const NS = "dsh-manage-session";
    const zh$1 = { "panel.title": "会话管理", "card.title": "设置", "only.zh": "仅中文" };
    const registeredDictionaries = { ru: { "panel.title": "Сессии", "card.title": "Настройки" }, en: { "panel.title": "Sessions", "card.title": "Settings" } };
    function format(template, params) { return template; }
    function translate(t, key, params) {
      if (t !== void 0) try {
        const hit = t(key, params);
        if (typeof hit === "string" && hit !== "" && hit !== key) return hit;
      } catch {}
      return format(zh$1[key] ?? key, params);
    }
    function translate$1(locale, key, params) {
      const raw = locale?.(key, params);
      if (typeof raw === "string" && raw !== "" && raw !== key) return raw;
      return zh$1[key] ?? key;
    }
    function apply(ctx) {
      const locale = ctx.get("locale");
      if (locale !== void 0 && typeof locale.register === "function") ctx.effect(() => locale.register(NS, registeredDictionaries), "dsh-manage-session: dictionaries");
      if (ctx.get("slots") === void 0) return;
    }
    exports.translate = translate;
    exports.translate$1 = translate$1;
    exports.apply = apply;
    return module.exports;
  }
});`

function loadBundle(source) {
  let loaded = null
  new Function('window', source)({ __ModuleLoader__: { load(definition) { loaded = definition } } })
  if (loaded === null) throw new Error('fixture bundle did not register')
  return loaded.factory(() => ({}))
}

/* ---- pure transform and runtime locale behavior -------------------------- */

{
  const patched = patchManageSessionSource(FIXTURE)
  assert.equal(patched.changed, true)
  assert.ok(patched.text.includes(MANAGE_SESSION_FIX_MARKER))
  assert.equal((patched.text.match(/__qolsActiveLocaleT/gu) ?? []).length, 4)
  const again = patchManageSessionSource(patched.text)
  assert.equal(again.changed, false)
  assert.equal(again.text, patched.text)

  const module = loadBundle(patched.text)
  const active = { locale: 'ru' }
  const registered = {}
  const fakeLocale = {
    register(ns, dictionaries) { registered[ns] = dictionaries; return () => {} },
    bind(ns) { return (key) => registered[ns]?.[active.locale]?.[key] ?? key },
  }
  const disposers = []
  const ctx = {
    effect(fn) { const dispose = fn(); if (typeof dispose === 'function') disposers.push(dispose) },
    get(name) { return name === 'locale' ? fakeLocale : undefined },
  }
  module.apply(ctx)
  assert.equal(registered[MANAGE_SESSION_NAME].ru['panel.title'], 'Сессии')
  assert.equal(module.translate(undefined, 'panel.title'), 'Сессии', 'translate() uses the active DSH locale')
  assert.equal(module.translate$1(undefined, 'card.title'), 'Настройки', 'translate$1() uses the active DSH locale')
  assert.equal(module.translate$1(undefined, 'only.zh'), '仅中文', 'missing keys still fall back to Chinese')
  assert.equal(module.translate(undefined, 'only.zh'), '仅中文')
  assert.equal(module.translate((key) => key === 'card.title' ? 'Explicit' : key, 'card.title'), 'Explicit', 'an explicit translator still wins')
  assert.equal(module.translate$1((key) => key === 'panel.title' ? 'Direct' : key, 'panel.title'), 'Direct')
  active.locale = 'en'
  assert.equal(module.translate(undefined, 'panel.title'), 'Sessions', 'the binding follows live locale changes')
  assert.equal(module.translate$1(undefined, 'card.title'), 'Settings')
  for (const dispose of disposers) dispose()
}

assert.throws(() => patchManageSessionSource('function unrelated() {}'), (error) => error.code === 'UNSUPPORTED')
assert.throws(() => patchManageSessionSource(''), (error) => error.code === 'UNSUPPORTED')

/* ---- profile repair: auto-detection, backup, idempotency, dry run -------- */

const temp = mkdtempSync(join(process.env.TEMP ?? process.env.TMP ?? tmpdir(), 'qols-manage-fix-'))
try {
  const home = join(temp, 'home')
  const profileDir = join(home, 'profiles', 'desktop')
  const packageDir = join(profileDir, 'node_modules', MANAGE_SESSION_NAME)
  const clientPath = join(packageDir, 'lib', 'client.js')
  const backupDir = join(temp, 'backups')
  mkdirSync(dirname(clientPath), { recursive: true })
  writeFileSync(join(packageDir, 'package.json'), JSON.stringify({ name: MANAGE_SESSION_NAME, version: '2.1.76' }))
  writeFileSync(clientPath, FIXTURE)
  const qolsLink = join(profileDir, 'node_modules', 'dsh-qols')
  try {
    symlinkSync(pluginRoot, qolsLink, process.platform === 'win32' ? 'junction' : 'dir')
  } catch {}

  const dry = repairManageSession({ dshHome: home, backupDir, dryRun: true })
  assert.equal(dry.ok, true)
  assert.equal(dry.profile, 'desktop')
  assert.equal(dry.version, '2.1.76')
  assert.equal(dry.changed, true)
  assert.equal(dry.alreadyFixed, false)
  assert.equal(dry.restartRequired, true)
  assert.equal(dry.backupPath, null)
  assert.equal(readFileSync(clientPath, 'utf8'), FIXTURE, 'dry run does not modify the client')

  const first = repairManageSession({ dshHome: home, backupDir })
  assert.equal(first.ok, true)
  assert.equal(first.changed, true)
  assert.equal(first.alreadyFixed, false)
  assert.equal(typeof first.backupPath, 'string')
  assert.ok(existsSync(first.backupPath), 'backup file exists')
  assert.equal(readFileSync(first.backupPath, 'utf8'), FIXTURE, 'backup holds the original client')
  const patchedFile = readFileSync(clientPath, 'utf8')
  assert.ok(patchedFile.includes(MANAGE_SESSION_FIX_MARKER))
  assert.ok(patchedFile.includes('__qolsActiveLocaleT'))

  const second = repairManageSession({ dshHome: home, backupDir })
  assert.equal(second.changed, false)
  assert.equal(second.alreadyFixed, true)
  assert.equal(second.restartRequired, false)
  assert.equal(second.backupPath, undefined)
  assert.equal(readFileSync(clientPath, 'utf8'), patchedFile, 'second repair is a no-op')

  const bomHome = join(temp, 'bom-home')
  const bomProfile = join(bomHome, 'profiles', 'other')
  const bomClient = join(bomProfile, 'node_modules', MANAGE_SESSION_NAME, 'lib', 'client.js')
  mkdirSync(dirname(bomClient), { recursive: true })
  writeFileSync(join(bomProfile, 'node_modules', MANAGE_SESSION_NAME, 'package.json'), JSON.stringify({ version: '2.1.77' }))
  writeFileSync(bomClient, '\uFEFF' + FIXTURE)
  const bomResult = repairManageSession({ dshHome: bomHome, backup: false })
  assert.equal(bomResult.changed, true)
  assert.equal(bomResult.backupPath, null)
  assert.equal(readFileSync(bomClient, 'utf8').charCodeAt(0), 0xFEFF, 'BOM is preserved')

  const unsupportedHome = join(temp, 'unsupported-home')
  const unsupportedClient = join(unsupportedHome, 'profiles', 'desktop', 'node_modules', MANAGE_SESSION_NAME, 'lib', 'client.js')
  mkdirSync(dirname(unsupportedClient), { recursive: true })
  writeFileSync(unsupportedClient, 'function unknown() {}')
  assert.throws(
    () => repairManageSession({ dshHome: unsupportedHome, backup: false }),
    (error) => error.code === 'UNSUPPORTED',
  )
  assert.equal(readFileSync(unsupportedClient, 'utf8'), 'function unknown() {}', 'unsupported bundles stay untouched')

  assert.throws(
    () => repairManageSession({ dshHome: join(temp, 'missing-home') }),
    (error) => error.code === 'NOT_FOUND',
  )
} finally {
  rmSync(temp, { recursive: true, force: true })
}

console.log('QOLS MANAGE SESSION FIX TESTS PASSED')
console.log('- patch anchors, idempotency and compile check are covered')
console.log('- patched translate helpers follow the active locale and keep zh fallback')
console.log('- profile auto-detection, backup, BOM preservation, dry run and errors are covered')
