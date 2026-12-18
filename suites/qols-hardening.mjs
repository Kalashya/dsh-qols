/**
 * Hardening regressions from the 2026-12-18 polish audit: body validation,
 * atomic persistence, ledger normalization, health reset and adapter teardown.
 */

import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'

import { createRegistry } from '../features/auto/registry.js'
import { diagnostics, recordRegistration, resetRegistrations } from '../features/health.js'
import { readJsonBody, writeAtomic } from '../features/util.js'
import { UsageLedger } from '../features/usage/ledger.js'

function ok(condition, message) {
  if (!condition) throw new Error(`FAILED: ${message}`)
}

async function bodyError(text, limit) {
  try {
    await readJsonBody(Readable.from([Buffer.from(text)]), limit)
    return null
  } catch (error) {
    return error.code
  }
}

// readJsonBody accepts an empty body and objects only, with stable error codes.
ok(JSON.stringify(await readJsonBody(Readable.from([]))) === '{}', 'empty body resolves to an empty object')
ok((await readJsonBody(Readable.from([Buffer.from('{"a":1}')]))).a === 1, 'a JSON object is parsed')
ok(await bodyError('{') === 'BODY_INVALID', 'malformed JSON is BODY_INVALID')
ok(await bodyError('[]') === 'BODY_INVALID', 'a JSON array is rejected')
ok(await bodyError('null') === 'BODY_INVALID', 'JSON null is rejected')
ok(await bodyError('x'.repeat(80), 64) === 'BODY_TOO_LARGE', 'an oversized body is BODY_TOO_LARGE')

// writeAtomic replaces the file, leaves no temporary sibling, and cleans up on failure.
const work = mkdtempSync(join(tmpdir(), 'qols-hardening-'))
const target = join(work, 'store.json')
writeAtomic(target, '{"ok":true}\n')
ok(readFileSync(target, 'utf8') === '{"ok":true}\n', 'writeAtomic writes the file')
ok(readdirSync(work).length === 1, 'no temporary file survives a successful write')
const directory = join(work, 'not-a-file')
mkdirSync(directory)
let failed = false
try { writeAtomic(directory, 'x') } catch { failed = true }
ok(failed, 'writeAtomic throws when the target cannot be replaced')
ok(readdirSync(work).every((name) => !name.endsWith('.tmp')), 'no temporary file survives a failed write')

// A ledger with corrupt rows loads only valid rows and never throws while summarizing.
const ledgerDir = join(work, 'ledger')
mkdirSync(ledgerDir)
const good = { at: 1700000000000, day: '2023-11-14', currency: 'USD', session: 's1', turn: 2, turnSource: 'session', model: 'm', input: 10, output: 5, cost: 0.01 }
writeFileSync(join(ledgerDir, 'ledger.jsonl'), [
  'not json',
  '[]',
  '{"at":"bad"}',
  JSON.stringify({ ...good, cost: -5 }),
  JSON.stringify(good),
  '',
].join('\n'), 'utf8')
const ledger = new UsageLedger({ dir: ledgerDir })
ok(ledger.size() === 2, `ledger keeps valid rows, got ${ledger.size()}`)
ok(ledger.entries.every((entry) => Number.isFinite(entry.cost) && entry.cost >= 0), 'cost is finite and non-negative')
ok(ledger.turnTotals('s1', 2).cost === 0.01, 'turn totals cost is computed from valid rows')
ok(ledger.daily(7).length === 1, 'daily summary groups valid rows')

// Health snapshot resets between applies and still reports failures.
recordRegistration('demo', null)
resetRegistrations()
ok(diagnostics([{ id: 'demo' }])[0].state === 'unregistered', 'resetRegistrations clears stale registrations')
recordRegistration('demo', new Error('boom'))
const failedRow = diagnostics([{ id: 'demo' }])[0]
ok(failedRow.state === 'failed' && failedRow.error.includes('boom'), 'a registration error is reported')

// Registered adapters are disposed, duplicates are not treated as success, and disposed registries stay closed.
let disposed = 0
const llm = { registerAdapter() { return { dispose() { disposed += 1 } } } }
const registry = createRegistry({ router: {}, log: () => {} })
registry.register(llm)
ok(registry.stats().registered === true, 'a successful registration is recorded')
registry.dispose()
ok(disposed === 1 && registry.stats().registered === false, 'dispose releases the adapter and clears registered')
registry.register(llm)
ok(disposed === 1 && registry.stats().registered === false, 'a disposed registry ignores later registrations')
const duplicate = createRegistry({ router: {}, log: () => {} })
duplicate.register({ registerAdapter() { const error = new Error('already registered'); error.code = 'DUPLICATE_ADAPTER'; throw error } })
ok(duplicate.stats().registered === false && /already registered/.test(duplicate.stats().lastError), 'a duplicate adapter is a logged failure, not success')
duplicate.dispose()

console.log('ok  JSON body validation uses stable codes')
console.log('ok  atomic writes clean up temporary files')
console.log('ok  malformed ledger rows are dropped')
console.log('ok  health registrations reset between applies')
console.log('ok  adapter teardown and duplicates are fail-safe')
console.log('QOLS HARDENING TESTS PASSED')
