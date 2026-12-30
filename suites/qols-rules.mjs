// Studio rules: file format, per-rule dynamic prompt sections, live CRUD and no limits.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const home = mkdtempSync(join(tmpdir(), 'qols-rules-home-'))
const project = mkdtempSync(join(tmpdir(), 'qols-rules-project-'))
mkdirSync(join(project, '.git'))
process.env.DSH_HOME = home
process.chdir(project)

// One enabled and one disabled rule on disk before the plugin registers.
const projectRules = join(project, '.dsh', 'rules')
mkdirSync(projectRules, { recursive: true })
writeFileSync(join(projectRules, 'style.md'), [
  '---',
  'name: "style"',
  'description: "House style"',
  '---',
  '',
  'Prefer short sentences.',
].join('\n'), 'utf8')
writeFileSync(join(projectRules, 'legacy.md'), [
  '---',
  'name: "legacy"',
  'description: "Old rule"',
  'enabled: false',
  '---',
  '',
  'This must not reach the model.',
].join('\n'), 'utf8')

const { feature } = await import('../features/studio/index.js')
const { parseRuleFile, serializeRule, validateRule } = await import('../features/studio/rules.js')

// --- frontmatter round-trip -------------------------------------------------
const parsed = parseRuleFile([
  '---',
  'name: "style"',
  'description: "House style"',
  'enabled: false',
  '---',
  '',
  'Prefer short sentences.',
].join('\n'))
if (parsed.data.name !== 'style') throw new Error('name was not parsed')
if (parsed.data.enabled !== false) throw new Error('enabled: false was not parsed')
if (parsed.body !== 'Prefer short sentences.') throw new Error('body was not split from frontmatter')
const serialized = serializeRule({ name: 'style', description: 'House style', enabled: false, body: 'Prefer short sentences.' })
if (!serialized.includes('enabled: false')) throw new Error('disabled flag was not serialized')
const missing = parseRuleFile('No frontmatter here')
if (missing.error !== 'missing frontmatter') throw new Error('a body-only file must be reported as missing frontmatter')
const invalid = validateRule({ name: 'Bad Name', description: '', body: '' })
if (invalid.errors.length < 3) throw new Error('invalid rule must report name, description and body')

// --- route and prompt section helpers --------------------------------------
function makeCtx() {
  const routes = new Map()
  const live = new Map()
  const registerCalls = []
  const ctx = {
    effect(factory) { factory(); return () => {} },
    inject(names, callback) {
      if (!names.includes('systemPrompt')) return () => {}
      callback({
        effect(factory) { factory(); return () => {} },
        systemPrompt: {
          section(definition) {
            registerCalls.push(definition.name)
            live.set(definition.name, definition)
            return () => {
              if (live.get(definition.name) === definition) live.delete(definition.name)
            }
          },
        },
      })
      return () => {}
    },
    webServer: { register(route) { routes.set(route.path, route); return () => {} } },
  }
  return { ctx, routes, live, registerCalls }
}

function assemble(live) {
  return [...live.values()]
    .sort((a, b) => a.order - b.order || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .map((definition) => ({
      name: definition.name,
      order: definition.order,
      interpolate: definition.interpolate,
      text: (typeof definition.text === 'function' ? definition.text({}) : definition.text).trim(),
    }))
}

function makeCaller(route) {
  return async function call(method, { body, url } = {}) {
    const state = { status: 0, headers: null, body: null }
    const res = {
      writeHead(status, headers) { state.status = status; state.headers = headers },
      end(payload) { state.body = payload ?? null },
    }
    const handlers = new Map()
    const req = {
      method,
      url: url ?? '/api/dsh-qols/studio/rules',
      on(event, handler) {
        const list = handlers.get(event) ?? []
        list.push(handler)
        handlers.set(event, list)
        return req
      },
      destroy() {},
    }
    if (body !== undefined) {
      setImmediate(() => {
        for (const handler of handlers.get('data') ?? []) handler(Buffer.from(body))
        for (const handler of handlers.get('end') ?? []) handler()
      })
    }
    await route.handler(req, res)
    return state
  }
}

const first = makeCtx()
feature.register(first.ctx)
const route = first.routes.get('/api/dsh-qols/studio/rules')
if (route === undefined) throw new Error('rules route was not registered')
if (route.kind !== 'exact') throw new Error('rules route must be exact')
const call = makeCaller(route)
async function json(method, options) {
  const result = await call(method, options)
  return { ...result, payload: result.body === null ? null : JSON.parse(result.body) }
}
const post = (rule) => json('POST', { body: JSON.stringify(rule) })
const remove = (source, name) => json('DELETE', { url: '/api/dsh-qols/studio/rules?source=' + encodeURIComponent(source) + '&name=' + encodeURIComponent(name) })

// --- initial mount ----------------------------------------------------------
const styleName = 'qols:rules:style:project'
const styleSection = first.live.get(styleName)
if (styleSection === undefined) throw new Error('enabled rule was not mounted as its own section')
if (styleSection.order !== 9000) throw new Error('rule section order is wrong: ' + styleSection.order)
if (typeof styleSection.text !== 'function') throw new Error('rule section must use a dynamic text callback')
if (styleSection.interpolate !== false) throw new Error('rule section must disable template interpolation')
if (!styleSection.text({}).includes('Prefer short sentences.')) throw new Error('enabled rule text is missing from the section')
if (first.live.has('qols:rules:legacy:project')) throw new Error('disabled rule must not be mounted')
if ([...first.live.values()].some((entry) => typeof entry.text === 'string' && entry.text.includes('This must not reach the model.'))) {
  throw new Error('disabled rule leaked into the prompt')
}
const initialAssembly = assemble(first.live)
if (initialAssembly.length !== 1 || initialAssembly[0].name !== styleName) throw new Error('only the enabled rule should be in the prompt')
if (initialAssembly[0].text.includes('This must not reach the model.')) throw new Error('disabled rule leaked into assembled prompt')

const empty = await json('GET')
if (empty.status !== 200) throw new Error('GET status ' + empty.status)
if (empty.payload.roots.length !== 2) throw new Error('GET must describe both roots')
const projectRoot = empty.payload.roots.find((root) => root.id === 'project')
if (projectRoot.available !== true) throw new Error('project root must be available inside a git repo')
if (!projectRoot.dir.endsWith(join('.dsh', 'rules'))) throw new Error('project rules path is wrong: ' + projectRoot.dir)
if (empty.payload.rules.length !== 2) throw new Error('both rule files must be listed')
if (empty.payload.preview.includes('This must not reach the model.')) throw new Error('preview leaked a disabled rule')
if (empty.payload.section.applied !== true) throw new Error('section must be reported as applied')
if (empty.payload.section.count !== 1 || empty.payload.section.mountedCount !== 1) throw new Error('GET must report per-rule section counts')
if (!Array.isArray(empty.payload.sections) || empty.payload.sections[0].name !== styleName || empty.payload.sections[0].mounted !== true) {
  throw new Error('GET must list the mounted rule section')
}
if (empty.payload.sections.some((entry) => entry.rule === 'legacy')) throw new Error('disabled rule must not appear in mounted sections')

// --- create in the user root -------------------------------------------------
const created = await post({
  source: 'user',
  name: 'answer-short',
  description: 'Keep answers short',
  enabled: true,
  body: 'Answer in three sentences.',
})
if (created.status !== 200 || created.payload.ok !== true) throw new Error('POST did not create the rule: ' + created.body)
const userFile = join(home, 'rules', 'answer-short.md')
if (!existsSync(userFile)) throw new Error('the rule file was not written')
const text = readFileSync(userFile, 'utf8')
if (!text.includes('name: "answer-short"') || !text.includes('Answer in three sentences.')) throw new Error('the written rule is incomplete')
const answerName = 'qols:rules:answer-short:user'
if (!first.live.has(answerName)) throw new Error('a newly saved rule must be mounted without a restart')
if (first.live.has('qols:rules') || [...first.live.keys()].some((name) => !name.startsWith('qols:rules:'))) {
  throw new Error('rules must not use one aggregate section')
}
if (!assemble(first.live).some((entry) => entry.name === answerName && entry.text.includes('Answer in three sentences.'))) {
  throw new Error('a newly saved rule did not reach the assembled prompt')
}
const listed = await json('GET')
if (listed.payload.rules.length !== 3) throw new Error('the saved rule must be listed')
if (!listed.payload.preview.includes('Answer in three sentences.')) throw new Error('the preview must include the saved rule')
if (listed.payload.section.mountedCount !== 2) throw new Error('saving a rule must mount its section live')
if (listed.payload.section.mountedBytes <= empty.payload.section.mountedBytes) throw new Error('mounted bytes must grow after mounting a rule')

// --- generated artificial rules far beyond every old cap --------------------
const sentinels = {
  mega: 'MEGA_TAIL_SENTINEL_END',
  description: 'GIANT_DESCRIPTION_SENTINEL_END',
  lines: 'MANY_LINES_TAIL_SENTINEL_END',
  braces: '{{literal}} and {{...}}',
}
const megaBody = Array.from({ length: 4000 }, (_, i) => 'line ' + i + ': ' + 'x'.repeat(240) + ' ' + sentinels.mega + '-' + i).join('\n')
  + '\n' + sentinels.mega
const megaDescription = 'Mega description ' + 'd'.repeat(700) + ' ' + sentinels.description
if (megaBody.length <= 1_000_000) throw new Error('test fixture must exceed 1 MB')
if (megaDescription.length <= 512) throw new Error('test fixture description must exceed 512 chars')
const megaPayload = JSON.stringify({
  source: 'user',
  name: 'mega-rule',
  description: megaDescription,
  enabled: true,
  body: megaBody,
})
if (Buffer.byteLength(megaPayload) <= 64 * 1024) throw new Error('test fixture POST body must exceed old 64 KiB limit')
const mega = await post(JSON.parse(megaPayload))
if (mega.status !== 200 || mega.payload.ok !== true) throw new Error('mega rule must be accepted: ' + mega.body)
const megaFile = join(home, 'rules', 'mega-rule.md')
if (statSync(megaFile).size <= 1_000_000) throw new Error('mega rule file was truncated on disk')
const megaSectionName = 'qols:rules:mega-rule:user'
const megaMounted = first.live.get(megaSectionName)
if (megaMounted === undefined) throw new Error('mega rule section was not mounted')
const megaText = megaMounted.text({})
if (megaText.length < megaBody.length) throw new Error('mega rule text was truncated in the mounted section')
if (!megaText.endsWith(sentinels.mega)) throw new Error('mega rule tail is missing from the mounted section')
if (!megaText.includes('line 3999:')) throw new Error('mega rule last line is missing')
if (!megaText.includes(megaDescription)) throw new Error('mega rule description was truncated')

const giantDesc = await post({
  source: 'user',
  name: 'giant-description',
  description: 'desc ' + 'q'.repeat(3000) + ' ' + sentinels.description,
  enabled: true,
  body: 'Body under a giant description.',
})
if (giantDesc.status !== 200) throw new Error('giant description must be accepted: ' + giantDesc.body)
if (!first.live.get('qols:rules:giant-description:user').text({}).includes(sentinels.description)) {
  throw new Error('giant description did not reach the prompt in full')
}

const manyBody = Array.from({ length: 6000 }, (_, i) => 'rule-line-' + String(i).padStart(5, '0')).join('\n') + '\n' + sentinels.lines
const many = await post({ source: 'user', name: 'many-lines', description: 'Many lines', enabled: true, body: manyBody })
if (many.status !== 200) throw new Error('many-line rule must be accepted: ' + many.body)
const manyMounted = first.live.get('qols:rules:many-lines:user')
if (manyMounted === undefined || !manyMounted.text({}).includes('rule-line-00000') || !manyMounted.text({}).includes(sentinels.lines)) {
  throw new Error('many-line rule was truncated in the prompt')
}

const longName = 'long-' + 'a'.repeat(80)
const longRule = await post({ source: 'user', name: longName, description: 'Long kebab name', enabled: true, body: 'Long names are allowed.' })
if (longRule.status !== 200) throw new Error('long kebab rule name must be accepted: ' + longRule.body)
if (longRule.payload.rule.name !== longName) throw new Error('long rule name changed')
if (!first.live.has('qols:rules:' + longName + ':user')) throw new Error('long-name rule section was not mounted')

const braces = await post({ source: 'project', name: 'braces-rule', description: 'Braces stay literal', enabled: true, body: 'Keep ' + sentinels.braces + ' tokens unchanged.' })
if (braces.status !== 200) throw new Error('braces rule must be accepted: ' + braces.body)
const bracesMounted = first.live.get('qols:rules:braces-rule:project')
if (bracesMounted === undefined || bracesMounted.interpolate !== false) throw new Error('braces rule must disable interpolation')
if (!bracesMounted.text({}).includes(sentinels.braces)) throw new Error('braces content was altered')

const bigList = await json('GET')
if (bigList.status !== 200) throw new Error('GET after stress rules failed: ' + bigList.status)
if (bigList.payload.rules.length !== 8) throw new Error('all 8 rule files must be listed, got ' + bigList.payload.rules.length)
if (bigList.payload.section.mountedCount !== 7) throw new Error('7 enabled rules must be mounted, got ' + bigList.payload.section.mountedCount)
if (bigList.payload.sections.length !== 7) throw new Error('GET sections must list each enabled rule')
for (const sentinel of [sentinels.mega, sentinels.description, sentinels.lines, sentinels.braces]) {
  if (!bigList.payload.preview.includes(sentinel)) throw new Error('preview truncated: missing ' + sentinel)
}
const bigAssembly = assemble(first.live)
const megaInAssembly = bigAssembly.find((entry) => entry.name === megaSectionName)
if (megaInAssembly === undefined || megaInAssembly.text.length < megaBody.length) throw new Error('assembled prompt truncated mega rule')
if (bigAssembly.filter((entry) => entry.name === styleName).length !== 1) throw new Error('duplicate section for one rule')

// Cache v2 must hold all sections and the full untruncated text.
const cacheFile = join(home, 'storages', 'qols', 'studio', 'rules-cache.json')
const cache = JSON.parse(readFileSync(cacheFile, 'utf8'))
if (cache.version !== 2) throw new Error('rules cache version must be 2')
if (!Array.isArray(cache.sections) || cache.sections.length !== 7) throw new Error('rules cache must store every section')
const cachedMega = cache.sections.find((section) => section.name === megaSectionName)
if (cachedMega === undefined || cachedMega.text.length < megaBody.length) throw new Error('rules cache truncated mega rule')
if (cache.text.length < 1_000_000) throw new Error('rules cache truncated merged text')

// --- live update without re-registering the section -------------------------
const styleCallsBefore = first.registerCalls.filter((name) => name === styleName).length
const updated = await post({ source: 'project', name: 'style', description: 'House style', enabled: true, body: 'UPDATED-STYLE-LIVE-SENTINEL' })
if (updated.status !== 200) throw new Error('updating a rule failed: ' + updated.body)
if (first.registerCalls.filter((name) => name === styleName).length !== styleCallsBefore) {
  throw new Error('live edit must update the dynamic section without re-registering it')
}
const updatedStyle = first.live.get(styleName).text({})
if (!updatedStyle.includes('UPDATED-STYLE-LIVE-SENTINEL') || updatedStyle.includes('Prefer short sentences.')) {
  throw new Error('live edit did not update the mounted section text')
}
if (!assemble(first.live).some((entry) => entry.name === styleName && entry.text.includes('UPDATED-STYLE-LIVE-SENTINEL'))) {
  throw new Error('live edit did not reach the next assembly')
}

// --- disable / re-enable ----------------------------------------------------
const disabled = await post({ source: 'project', name: 'style', description: 'House style', enabled: false, body: 'DISABLED-STYLE-SENTINEL' })
if (disabled.status !== 200) throw new Error('disabling a rule failed: ' + disabled.body)
if (first.live.has(styleName)) throw new Error('a disabled rule section must be disposed')
if (assemble(first.live).some((entry) => entry.name === styleName)) throw new Error('a disabled rule must leave the prompt')
const disabledList = await json('GET')
if (disabledList.payload.section.mountedCount !== 6) throw new Error('disabling must drop mountedCount')
if (disabledList.payload.sections.some((entry) => entry.name === styleName)) throw new Error('disabled rule must not be in mounted sections')
if (disabledList.payload.preview.includes('DISABLED-STYLE-SENTINEL')) throw new Error('disabled rule leaked into preview')
const reenabled = await post({ source: 'project', name: 'style', description: 'House style', enabled: true, body: 'RE-ENABLED-STYLE-SENTINEL' })
if (reenabled.status !== 200 || !first.live.has(styleName)) throw new Error('re-enabling a rule must mount it again')
if (!first.live.get(styleName).text({}).includes('RE-ENABLED-STYLE-SENTINEL')) throw new Error('re-enabled rule text missing')

// --- external file added while running --------------------------------------
writeFileSync(join(projectRules, 'external.md'), [
  '---',
  'name: "external"',
  'description: "Added on disk"',
  '---',
  '',
  'EXTERNAL-LIVE-RULE-SENTINEL',
].join('\n'), 'utf8')
const afterExternal = await json('GET')
if (afterExternal.status !== 200) throw new Error('GET after external file failed')
if (!first.live.has('qols:rules:external:project')) throw new Error('GET must pick up a rule added on disk')
if (!assemble(first.live).some((entry) => entry.name === 'qols:rules:external:project' && entry.text.includes('EXTERNAL-LIVE-RULE-SENTINEL'))) {
  throw new Error('externally added rule did not reach the prompt')
}
if (afterExternal.payload.section.mountedCount !== 8) throw new Error('external rule must be counted as mounted, got ' + afterExternal.payload.section.mountedCount)

// --- delete ----------------------------------------------------------------
const removed = await remove('user', 'mega-rule')
if (removed.status !== 200 || existsSync(megaFile)) throw new Error('DELETE did not remove the rule file')
if (first.live.has(megaSectionName)) throw new Error('deleted rule section must be disposed')
if (assemble(first.live).some((entry) => entry.text.includes(sentinels.mega))) throw new Error('deleted rule leaked into the prompt')
const afterDelete = await json('GET')
if (afterDelete.payload.rules.some((rule) => rule.name === 'mega-rule')) throw new Error('deleted rule still listed')
if (afterDelete.payload.preview.includes(sentinels.mega)) throw new Error('deleted rule still in preview')

// --- validation / method handling -------------------------------------------
const bad = await post({ source: 'user', name: 'Bad Name', description: 'x', body: 'y' })
if (bad.status !== 400 || bad.payload.code !== 'INVALID') throw new Error('invalid name must be 400 INVALID')
const emptyBody = await post({ source: 'user', name: 'empty-body', description: 'x', body: '   ' })
if (emptyBody.status !== 400 || emptyBody.payload.code !== 'INVALID') throw new Error('empty body must be 400 INVALID')
const missingDelete = await json('DELETE', { url: '/api/dsh-qols/studio/rules?source=user&name=absent' })
if (missingDelete.status !== 404) throw new Error('deleting a missing rule must be 404')
const traversal = await json('DELETE', { url: '/api/dsh-qols/studio/rules?source=user&name=..%2Fevil' })
if (traversal.status !== 400) throw new Error('a traversal name must be 400')
const put = await json('PUT')
if (put.status !== 405 || put.headers.allow !== 'GET, POST, DELETE') throw new Error('unsupported methods must be 405 with allow')

// --- second registration reads the v2 cache without losing content ----------
const second = makeCtx()
feature.register(second.ctx)
const secondAssembly = assemble(second.live)
if (second.live.size !== first.live.size) throw new Error('cache-backed second registration mounted a different number of sections')
for (const entry of assemble(first.live)) {
  const match = secondAssembly.find((item) => item.name === entry.name)
  if (match === undefined || match.text !== entry.text) throw new Error('cache-backed registration changed section ' + entry.name)
}
const secondGiant = second.live.get('qols:rules:giant-description:user')
if (secondGiant === undefined || !secondGiant.text({}).includes(sentinels.description)) throw new Error('cache-backed registration truncated giant description')
const secondMany = second.live.get('qols:rules:many-lines:user')
if (secondMany === undefined || !secondMany.text({}).includes(sentinels.lines)) throw new Error('cache-backed registration truncated many-line rule')

console.log('QOLS RULES TESTS PASSED')
console.log('- frontmatter round-trip keeps name, description, enabled and body')
console.log('- every enabled rule is mounted as its own dynamic qols:rules:<name>:<source> section')
console.log('- artificial rules of >1 MB, 4000/6000 lines, >3000-char description and 80-char name pass untruncated')
console.log('- POST over the old 64 KiB body limit works; GET, preview and assembly stay complete')
console.log('- live edit updates the callback without re-registering; disable/re-enable and delete re-sync sections')
console.log('- external disk edits are picked up on GET; cache v2 preserves full contents across reload')
console.log('- invalid names, empty bodies, missing deletes, traversal and PUT are rejected')
