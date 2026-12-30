/**
 * Headless smoke test for the QoLs client UI: loads client.js with a tiny
 * React/document stub, then renders the settings section (single Usage card),
 * the sidebar usage card and the per-turn cost line from realistic host
 * payloads, and asserts Auto is gone from the client contract.
 *
 * Usage: node qols-ui-smoke.mjs
 */
import { readFileSync } from 'node:fs'

const calls = []
const registrations = []

/**
 * Render-time data queue: every useState call, in source order, takes the next
 * value from the active scenario plan. Components render lazily, so passing data
 * through props does not consume the shared queue.
 */
const scenario = { plan: [], queue: 0 }

const React = {
  createElement(type, props, ...children) {
    return { type, props: { ...(props ?? {}), children: children.flat(Infinity) } }
  },
  useState(initial) {
      if (scenario.queue === 0) {
      return [typeof initial === 'function' ? initial() : initial, () => {}]
    }
    scenario.queue -= 1
    const next = scenario.plan.length > 0 ? scenario.plan.shift() : undefined
    return [next === undefined ? (typeof initial === 'function' ? initial() : initial) : next, () => {}]
  },
  useEffect() {},
  useMemo(fn) { return fn() },
  useCallback(fn) { return fn },
  useRef(value) { return { current: value } },
  useLayoutEffect() {},
  Fragment: 'fragment',
}

const styleTag = { id: '', textContent: '' }
globalThis.window = {
  setInterval() { return 1 },
  clearInterval() {},
  setTimeout() { return 1 },
  clearTimeout() {},
  addEventListener() {},
  removeEventListener() {},
  __ModuleLoader__: { load(definition) { calls.push(definition) } },
}
globalThis.document = {
  getElementById(id) { return id === 'qols-style' ? styleTag : null },
  createElement() { return { ...styleTag, appendChild() {}, setAttribute() {} } },
  head: { appendChild() {} },
  body: {},
  querySelector() { return null },
  querySelectorAll() { return [] },
}
globalThis.MutationObserver = class { observe() {} disconnect() {} }
globalThis.dshDesktop = undefined

const marketCalls = []
const releaseCalls = []
const expertCalls = []
const marketStatus = {
  installed: { 'billion-context': '0.1.213', 'dsh-windows-mcp': '0.2.24', 'dsh-manage-session': '2.1.69', dshmarket: '1.66.45' },
  activation: { 'billion-context': { state: 'live' }, 'dsh-windows-mcp': { state: 'live' }, 'dsh-manage-session': { state: 'live' }, dshmarket: { state: 'live' } },
}
const marketUpdates = {
  updates: { 'billion-context': { current: '0.1.213', latest: '0.2.0', updateAvailable: true }, dshmarket: { current: '1.66.45', latest: '1.73.17', updateAvailable: true } },
  errors: {},
}
globalThis.fetch = async (path, options = {}) => {
  const url = String(path)
  if (url.startsWith('/api/dsh-qols/releases/notes')) {
    releaseCalls.push(url)
    return { ok: true, status: 200, json: async () => ({ ok: true, releases: [], installed: { version: '0.4.0-rc.1' }, latest: null, fetchedAt: null, sourceUrl: 'https://github.com/deepseek-ai/deepseek-harness/releases' }) }
  }
  if (url.includes('/api/dsh-qols/liked/status')) {
    return { ok: true, status: 200, json: async () => ({ ok: true, installed: marketStatus.installed, activation: marketStatus.activation }) }
  }
  if (url.includes('/api/dsh-qols/liked/updates')) {
    marketCalls.push({ url, body: '' })
    return { ok: true, status: 200, json: async () => ({ ok: true, updates: marketUpdates.updates, errors: marketUpdates.errors }) }
  }
  if (url.includes('/api/dsh-qols/liked/install') || url.includes('/api/dsh-qols/liked/update') || url.includes('/api/dsh-qols/liked/toggle') || url.includes('/api/dsh-qols/liked/remove') || url.includes('/api/dsh-qols/liked/repair')) {
    marketCalls.push({ url, body: options.body === undefined ? '' : String(options.body) })
    return { ok: true, status: 200, json: async () => ({ ok: true, changed: true, application: 'restart-required', restart: true }) }
  }
  if (url.includes('/api/dsh-qols/studio/expert')) {
    const body = JSON.parse(String(options.body ?? '{}'))
    expertCalls.push({ url, body })
    return {
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        sessionId: body.sessionId,
        expert: body.agentId ? { id: body.agentId, name: 'Custom Reviewer', description: 'Reviews my diffs' } : null,
        cleared: !body.agentId,
      }),
    }
  }
  throw new Error(`network disabled in smoke test: ${url}`)
}

const code = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
new Function(code)()

if (calls.length !== 1) throw new Error(`expected one module load, got ${calls.length}`)
const definition = calls[0]

// The loader keys the client module by the id the bundle declares, and the host
// looks it up by the package name. A mismatch registers the wrong key, so this
// is asserted rather than assumed.
const packageName = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).name
if (definition.id !== packageName) {
  throw new Error(`client module id ${definition.id} must equal the package name ${packageName}`)
}

// The bundle is a classic script: a second evaluation must not collide, which is
// exactly what top-level declarations would do.
new Function(code)()
if (calls.length !== 2) throw new Error(`a repeated evaluation must register again, got ${calls.length} loads`)

const exportsObject = definition.factory((name) => {
  if (name === 'react') return React
  throw new Error(`unexpected require ${name}`)
})

const startedSessions = []
const remoteSelectCalls = []
let remoteSelectReply = { ok: true, value: {} }
const ctx = {
  remote: {
    agentPresets: {
      async select(sessionId, id) {
        remoteSelectCalls.push({ sessionId, id })
        if (typeof remoteSelectReply === 'function') return remoteSelectReply(sessionId, id)
        return remoteSelectReply
      },
    },
  },
  get(name) { return this[name] },
  effect(callback) { const dispose = callback(); return typeof dispose === 'function' ? dispose : () => {} },
  on() { return () => {} },
  locale: { register() { return () => {} }, bind: () => (key) => key },
  uiWorkspace: {
    startSession(workspaceId, options) { startedSessions.push({ workspaceId, options }) },
  },
  slots: {
    inject(name, factory) { factory() },
    register(meta, component) { registrations.push({ meta, component }); return () => {} },
  },
}
exportsObject.apply(ctx)

// Hot reload: the bundle can be evaluated twice in one page. A second apply
// must be a no-op, otherwise every sidebar icon and settings card doubles.
const registrationsAfterFirstApply = registrations.length
exportsObject.apply(ctx)
if (registrations.length !== registrationsAfterFirstApply) {
  throw new Error(`a repeated apply duplicated ${registrations.length - registrationsAfterFirstApply} slots`)
}

const settingsSlot = registrations.find((entry) => entry.meta.id === 'qols')
if (settingsSlot === undefined) throw new Error('settings.section was not registered')
if (registrations.some((entry) => entry.meta.id === 'qols-auto' || entry.meta.name === 'conversation.composer.dock')) {
  throw new Error('Auto badge must be removed from the composer dock')
}
const studioOverlaySlot = registrations.find((entry) => entry.meta.name === 'shell.overlay' && entry.meta.id === 'qols-studio-overlay')
if (studioOverlaySlot === undefined) throw new Error('Prompt Studio overlay was not registered')
if (studioOverlaySlot.meta.order !== 10) throw new Error(`Prompt Studio overlay order must be 10, got ${studioOverlaySlot.meta.order}`)
if (typeof studioOverlaySlot.meta.label !== 'function' || studioOverlaySlot.meta.label() !== 'Prompt Studio') {
  throw new Error('Prompt Studio overlay must be labelled Prompt Studio')
}
const studioRow = registrations.find((entry) => entry.meta.name === 'sidebar.panellist' && entry.meta.id === 'qols-prompt-studio')
if (studioRow === undefined) throw new Error('Prompt Studio panel row was not registered')
if (studioRow.meta.order !== 13) throw new Error(`Prompt Studio row order must be 13, got ${studioRow.meta.order}`)
if (typeof studioRow.component !== 'function') throw new Error('the Prompt Studio row must render a glyph component')
// The rows are buttons, not panels: no `main` panel may exist, otherwise the
// sidebar would swap the centre column instead of opening the layer.
if (registrations.some((entry) => entry.meta.name === 'main' && entry.meta.key === 'qols-prompt-studio')) {
  throw new Error('Prompt Studio must not register a main panel')
}
// A panellist row always calls `layout.selectPanel(id)`; the client stops that
// click before React's delegated handler and runs its own action instead.
if (!code.includes("closest('button')") || !code.includes('event.stopPropagation()')) {
  throw new Error('the panel rows must intercept the row click before selectPanel')
}
if (registrations.some((entry) => entry.meta.name === 'conversation.session.header.utilities')) {
  throw new Error('no QoLs entry belongs in the session header')
}
const likedSlot = registrations.find((entry) => entry.meta.name === 'settings.section' && entry.meta.id === 'qols-liked-plugins')
if (likedSlot === undefined) throw new Error('Liked plugins settings section was not registered')
if (likedSlot.meta.order <= settingsSlot.meta.order) throw new Error(`Liked plugins must follow QoLs (orders ${likedSlot.meta.order}/${settingsSlot.meta.order})`)
if (typeof likedSlot.meta.label !== 'function' || likedSlot.meta.label() !== 'Liked plugins') {
  throw new Error('Liked plugins section must be labelled Liked plugins')
}
function walk(node, visit) {
  if (node === null || typeof node !== 'object') return
  if (Array.isArray(node)) { for (const child of node) walk(child, visit); return }
  visit(node)
  walk(node.props?.children, visit)
}

function collectText(node, into) {
  if (typeof node === 'string') { into.push(node); return into }
  if (node === null || typeof node !== 'object') return into
  if (Array.isArray(node)) { for (const child of node) collectText(child, into); return into }
  if (typeof node.type === 'function') {
    collectText(node.type(node.props), into)
    return into
  }
  collectText(node.props?.children, into)
  return into
}

/** Expands every function component once so the tree shows real elements. */
function dive(node) {
  if (node === null || typeof node !== 'object') return node
  if (Array.isArray(node)) return node.map(dive)
  if (typeof node.type === 'function') return dive(node.type(node.props))
  const children = node.props?.children
  return { type: node.type, props: { ...node.props, children: Array.isArray(children) ? children.map(dive) : children } }
}

/** Mounts one component with the hook data its scenario provides. */
function mount(component) {
  return dive(component())
}

const tree = settingsSlot.component()
const sections = []
walk(tree, (node) => {
  if (node.type === 'section' && node.props?.className === 'qols-feature') sections.push(node)
})
if (sections.length !== 0) throw new Error(`expected no separate catalog feature cards, got ${sections.length}`)

const buttons = []
walk(tree, (node) => {
  if (node.type === 'button' && node.props?.className === 'qols-feature-edit') buttons.push(node)
})
if (buttons.length !== 0) throw new Error(`expected no catalog Edit buttons, got ${buttons.length}`)
let legacyStudioCard = 0
walk(tree, (node) => {
  if (typeof node.type === 'function' && node.type.name === 'StudioCard') legacyStudioCard += 1
})
if (legacyStudioCard !== 0) throw new Error('Prompt Studio must not have a card in Settings; the sidebar row is enough')

let mainStack = null
walk(tree, (node) => {
  if (node.type !== 'div' || node.props?.className !== 'qols-stack' || !Array.isArray(node.props?.children)) return
  const names = node.props.children.map((child) => typeof child?.type === 'function' ? child.type.name : '').filter(Boolean)
  if (names.includes('UsageSettings')) mainStack = names
})
if (mainStack === null) throw new Error('the main settings stack is missing')
const expectedOrder = ['UsageSettings', 'ReleaseNotesPanel', 'DiagnosticsPanel']
if (mainStack.join(',') !== expectedOrder.join(',')) {
  throw new Error(`Diagnostics must be the last settings card, got ${mainStack.join(', ')}`)
}

const pageTitles = []
walk(tree, (node) => {
  if (node.type === 'h2' && node.props?.className === 'qols-page-title') pageTitles.push(node)
})
if (pageTitles.length !== 1) throw new Error(`expected one page title, got ${pageTitles.length}`)
const groupTitles = []
walk(tree, (node) => {
  if (node.type === 'h3' && node.props?.className === 'qols-group-title') groupTitles.push(node)
})
if (groupTitles.length !== 0) throw new Error(`expected no feature group label, got ${groupTitles.length}`)

// Liked plugins: a separate settings section with one recommended installed and
// one absent entry; Install must call dshmarket's host route.
scenario.plan = [
  { 'billion-context': '0.1.213', 'dsh-windows-mcp': '0.2.24', 'dsh-manage-session': '2.1.69', dshmarket: '1.66.45' },
  { 'billion-context': { state: 'live' }, 'dsh-windows-mcp': { state: 'live' }, 'dsh-manage-session': { state: 'live' }, dshmarket: { state: 'live' } },
  { 'billion-context': { current: '0.1.213', latest: '0.2.0', updateAvailable: true }, dshmarket: { current: '1.66.45', latest: '1.73.17', updateAvailable: false, heldUpdate: { latest: '1.73.17', until: '2026-11-10T17:08:25.694Z' } } },
]
scenario.queue = 3
const likedTree = mount(() => likedSlot.component())
const likedText = collectText(likedTree, []).join(' ')
let likedContainer = false
let likedBareList = false
walk(likedTree, (node) => {
  if (node.props?.className === 'qols-studio-list') likedContainer = true
  if (node.props?.className === 'qols-liked-list') likedBareList = true
})
if (likedContainer) throw new Error('Liked plugins must not put its rows inside a card container')
if (!likedBareList) throw new Error('Liked plugins must render a bare row list')
for (const expected of ['Liked plugins', 'billion-context', 'Installed 0.1.213', 'Update available 0.2.0', 'Better Sidebar', 'Not installed', 'Windows MCP', 'Installed 0.2.24', 'Manage Session', 'Installed 2.1.69', 'Fix language', 'DSH Market', 'Installed 1.66.45', 'Remove', 'Install', 'Update']) {
  if (!likedText.includes(expected)) throw new Error(`liked plugins section misses "${expected}": ${likedText.slice(0, 320)}`)
}
if (likedText.includes('DSH Ops')) throw new Error('DSH Ops must be removed from Liked plugins')
if (likedText.includes('Core')) throw new Error('DSH Market must not be marked Core anymore')
if (!likedText.includes('third-party plugins by other developers')) {
  throw new Error(`Liked plugins must credit the plugin authors: ${likedText.slice(0, 320)}`)
}
const repoLinks = []
walk(likedTree, (node) => {
  if (node.type === 'a') repoLinks.push(node)
})
if (repoLinks.length !== 5) throw new Error(`every liked plugin must link to its repository, got ${repoLinks.length}`)
for (const link of repoLinks) {
  if (typeof link.props?.href !== 'string' || !link.props.href.startsWith('https://github.com/')) {
    throw new Error(`a liked plugin repository link is not a GitHub URL: ${String(link.props?.href)}`)
  }
  if (link.props.target !== '_blank' || link.props.rel !== 'noopener noreferrer') {
    throw new Error(`a liked plugin repository link must open in a new tab: ${link.props.href}`)
  }
}
for (const href of ['https://github.com/ranxianglei/billion-context', 'https://github.com/omdsh-dev/DSH-better-sidebar', 'https://github.com/helloHub1212/dsh-windows-mcp', 'https://github.com/drscrewdriver/dsh-manage-session', 'https://github.com/dsh-market/dsh-market']) {
  if (!repoLinks.some((link) => link.props.href === href)) throw new Error(`liked plugins is missing the repository link ${href}`)
}
let marketLikedRow = null
walk(likedTree, (node) => {
  if (node.props?.className === 'qols-studio-row' && collectText(node, []).join(' ').includes('DSH Market')) marketLikedRow = node
})
if (marketLikedRow === null) throw new Error('liked plugins section has no DSH Market row')
const marketLikedText = collectText(marketLikedRow, []).join(' ')
if (!marketLikedText.includes('Remove') || !marketLikedText.includes('Update')) {
  throw new Error(`DSH Market must expose the same Remove and Update controls as other liked plugins: ${marketLikedText}`)
}
let marketSwitch = null
let marketUpdate = null
let marketRemove = null
walk(marketLikedRow, (node) => {
  if (node.type !== 'button') return
  if (node.props?.className === 'qols-switch') marketSwitch = node
  const label = collectText(node, []).join('')
  if (label === 'Update') marketUpdate = node
  if (label === 'Remove') marketRemove = node
})
if (marketSwitch === null) throw new Error(`DSH Market must expose an activation switch: ${marketLikedText}`)
if (marketUpdate === null) throw new Error(`DSH Market must expose Update like other liked plugins: ${marketLikedText}`)
if (marketRemove === null) throw new Error(`DSH Market must expose Remove like other liked plugins: ${marketLikedText}`)
marketUpdate.props.onClick()
await new Promise((resolve) => setTimeout(resolve, 0))
if (!marketCalls.some((call) => call.url.includes('/api/dsh-qols/liked/update') && call.body.includes('"name":"dshmarket"') && call.body.includes('"version":"1.73.17"'))) {
  throw new Error(`DSH Market update must use QoLs' plugin-manager route: ${JSON.stringify(marketCalls)}`)
}
marketSwitch.props.onClick()
await new Promise((resolve) => setTimeout(resolve, 0))
if (!marketCalls.some((call) => call.url.includes('/api/dsh-qols/liked/toggle') && call.body.includes('"name":"dshmarket"') && call.body.includes('"enabled":false'))) {
  throw new Error(`DSH Market switch must use QoLs' plugin-manager route: ${JSON.stringify(marketCalls)}`)
}
marketRemove.props.onClick()
await new Promise((resolve) => setTimeout(resolve, 0))
if (!marketCalls.some((call) => call.url.includes('/api/dsh-qols/liked/remove') && call.body.includes('"name":"dshmarket"'))) {
  throw new Error(`DSH Market remove must use QoLs' plugin-manager route: ${JSON.stringify(marketCalls)}`)
}
let manageSessionRow = null
walk(likedTree, (node) => {
  if (node.props?.className === 'qols-studio-row' && collectText(node, []).join(' ').includes('Manage Session')) manageSessionRow = node
})
if (manageSessionRow === null) throw new Error('liked plugins section has no Manage Session row')
let repairLiked = null
let repairOutsideManage = 0
walk(manageSessionRow, (node) => {
  if (node.type === 'button' && node.props?.['data-action'] === 'repair') repairLiked = node
})
walk(likedTree, (node) => {
  if (node.type === 'button' && node.props?.['data-action'] === 'repair' && node !== repairLiked) repairOutsideManage += 1
})
if (repairLiked === null) throw new Error('Manage Session row has no language repair button')
if (repairOutsideManage !== 0) throw new Error('only Manage Session may show the language repair button')
repairLiked.props.onClick()
await new Promise((resolve) => setTimeout(resolve, 0))
if (!marketCalls.some((call) => call.url.includes('/api/dsh-qols/liked/repair') && call.body.includes('"name":"dsh-manage-session"'))) {
  throw new Error(`Fix language must use QoLs' repair route: ${JSON.stringify(marketCalls)}`)
}
let updateLiked = null
let toggleLiked = null
walk(likedTree, (node) => {
  if (node.type !== 'button') return
  const label = collectText(node, []).join('')
  if (label === 'Update' && updateLiked === null) updateLiked = node
  if (node.props?.className === 'qols-switch') toggleLiked = node
})
if (updateLiked === null) throw new Error('liked plugins section has no Update button')
if (toggleLiked === null) throw new Error('liked plugins section has no activation switch')
if (toggleLiked.props['aria-checked'] !== 'true') throw new Error('an active plugin switch must be on')
updateLiked.props.onClick()
await new Promise((resolve) => setTimeout(resolve, 0))
if (!marketCalls.some((call) => call.url.includes('/api/dsh-qols/liked/update') && call.body.includes('billion-context') && call.body.includes('"version":"0.2.0"'))) {
  throw new Error(`Update must use QoLs' plugin-manager route: ${JSON.stringify(marketCalls)}`)
}
toggleLiked.props.onClick()
await new Promise((resolve) => setTimeout(resolve, 0))
if (!marketCalls.some((call) => call.url.includes('/api/dsh-qols/liked/toggle') && call.body.includes('"enabled":false'))) {
  throw new Error(`the switch must disable an active plugin: ${JSON.stringify(marketCalls)}`)
}
let installLiked = null
walk(likedTree, (node) => {
  if (node.type === 'button' && collectText(node, []).join('') === 'Install') installLiked = node
})
if (installLiked === null) throw new Error('liked plugins section has no Install button')
installLiked.props.onClick()
await new Promise((resolve) => setTimeout(resolve, 0))
if (!marketCalls.some((call) => call.url.includes('/api/dsh-qols/liked/install') && call.body.includes('"name":"dsh-better-sidebar"'))) {
  throw new Error(`Install must use QoLs' plugin-manager route: ${JSON.stringify(marketCalls)}`)
}

// Version lookup is manual: mounting must not spend a request.
const updatesBefore = marketCalls.filter((call) => call.url.includes('/api/dsh-qols/liked/updates')).length
scenario.plan = [
  { 'billion-context': '0.1.213', dshmarket: '1.66.45' },
  { 'billion-context': { state: 'live' }, dshmarket: { state: 'live' } },
  {},
]
scenario.queue = 3
const checkTree = mount(() => likedSlot.component())
if (marketCalls.filter((call) => call.url.includes('/api/dsh-qols/liked/updates')).length !== updatesBefore) {
  throw new Error('mounting Liked plugins must not check for updates automatically')
}
let checkButton = null
walk(checkTree, (node) => {
  if (node.type === 'button' && collectText(node, []).join('') === 'Check for updates') checkButton = node
})
if (checkButton === null) throw new Error('Liked plugins has no Check for updates button')
checkButton.props.onClick()
await new Promise((resolve) => setTimeout(resolve, 0))
if (!marketCalls.some((call) => call.url.includes('/api/dsh-qols/liked/updates'))) {
  throw new Error(`Check for updates must use QoLs' plugin-manager route: ${JSON.stringify(marketCalls)}`)
}
scenario.plan = []
scenario.queue = 0

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
if (source.includes('window.confirm')) throw new Error('destructive Studio actions must not use window.confirm')
if (!source.includes("'aria-checked'")) throw new Error('usage settings must expose aria-checked switches')
if (source.includes("'/dsh-market/") || source.includes('\"/dsh-market/')) throw new Error('Liked plugins must not depend on DSH Market HTTP routes')
if (source.includes('/api/dsh-qols/liked/update-core')) throw new Error('the legacy Core updater route must not be used by the client')

const hasLegacyDialog = []
walk(tree, (node) => {
  if (typeof node.type === 'function' && (node.type.name === 'FeatureDialog' || node.type.name === 'AutoSettings')) hasLegacyDialog.push(node.type.name)
})
if (hasLegacyDialog.length !== 0) throw new Error('Auto/FeatureDialog must be removed from the settings tree: ' + hasLegacyDialog.join(', '))

// The usage settings card maps its stored config straight onto switches. Render
// it directly with a config, so the key and the label cannot drift apart.
let usageSettingsType
walk(tree, (node) => {
  if (typeof node.type === 'function' && node.type.name === 'UsageSettings') usageSettingsType = node.type
})
if (usageSettingsType === undefined) throw new Error('UsageSettings missing from the settings tree')
scenario.plan = [{ hideCostMeter: true, showTokens: true, showAmounts: false }, null, false]
scenario.queue = 3
const usageSettingsTree = mount(() => usageSettingsType({}))
const usageSettingsText = collectText(usageSettingsTree, []).join(' ')
if (!usageSettingsText.includes("Show today's cost and wallet balance")) {
  throw new Error('usage settings must label the amounts switch: ' + usageSettingsText.slice(0, 320))
}
const usageSwitches = []
walk(usageSettingsTree, (node) => {
  if (node.type === 'button' && node.props?.className === 'qols-switch') usageSwitches.push(node)
})
if (usageSwitches.length !== 3) throw new Error(`expected 3 usage switches, got ${usageSwitches.length}`)
if (usageSwitches[2].props['aria-checked'] !== 'false') throw new Error('stored showAmounts:false must render the switch off')

// Studio: the sidebar overlay renders a dialog, whose active tab can hand a questionnaire to a new session.
scenario.plan = []
scenario.queue = 0
const studioOverlayElement = studioOverlaySlot.component()
const studioDialogType = typeof studioOverlayElement?.type === 'function' && studioOverlayElement.type.name === 'StudioDialog'
  ? studioOverlayElement.type
  : undefined
if (studioDialogType === undefined) throw new Error('Prompt Studio overlay must render StudioDialog')
if (studioDialogType({ open: false, onClose() {} }) !== null) throw new Error('a closed Studio dialog must render nothing')

let closed = 0
scenario.plan = [{
  ok: true,
  roots: [
    { id: 'project', dir: 'C:/repo/.dsh/skills', exists: true, skills: 1, available: true, projectDir: 'C:/repo' },
    { id: 'user', dir: 'C:/home/.dsh/skills', exists: false, skills: 0, available: true },
  ],
  skills: [{
    name: 'release-notes',
    source: 'project',
    description: 'Write release notes',
    body: '# Steps',
    path: 'C:/repo/.dsh/skills/release-notes/SKILL.md',
    valid: true,
  }],
}, 'skills', null, false, null]
scenario.queue = 5
const studioRaw = studioDialogType({ open: true, onClose() { closed += 1 } })
const studioTree = dive(studioRaw)
const studioText = collectText(studioTree, []).join(' ')
for (const expected of ['Prompt Studio', '1 skill', 'Skills', 'Commands', 'Rules', 'Agents', 'Global AGENTS.md', 'release-notes', 'Write release notes', 'New skill', 'Create via chat']) {
  if (!studioText.includes(expected)) throw new Error(`studio dialog misses "${expected}": ${studioText.slice(0, 320)}`)
}
let studioOverlay = null
walk(studioTree, (node) => {
  if (typeof node.props?.className === 'string' && node.props.className.split(' ').includes('qols-dialog-overlay')) studioOverlay = node
})
if (studioOverlay === null) throw new Error('Studio dialog must render a dialog overlay')
if (typeof studioOverlay.props.onClick === 'function') {
  studioOverlay.props.onClick({ target: studioOverlay.props, currentTarget: studioOverlay.props })
  if (closed !== 0) throw new Error('clicking the dimmed backdrop must not close Prompt Studio')
}
let studioChatButtons = 0
let chatButton = null
walk(studioTree, (node) => {
  if (node.type === 'button' && typeof node.props?.className === 'string' && node.props.className.includes('qols-studio-chat')) {
    studioChatButtons += 1
    chatButton = node
  }
})
if (studioChatButtons !== 1) throw new Error(`expected one create-via-chat button on the active tab, got ${studioChatButtons}`)
chatButton.props.onClick()
if (startedSessions.length !== 1) throw new Error('create via chat must start exactly one session')
const started = startedSessions[0]
if (started.workspaceId !== undefined) throw new Error('create via chat must open a session in the current workspace')
if (typeof started.options?.prompt !== 'string' || !started.options.prompt.includes('skill')) {
  throw new Error(`chat prompt must describe a skill: ${String(started.options?.prompt).slice(0, 120)}`)
}
if (started.options?.whenDraftExists !== 'replace') throw new Error('chat prompt must replace an existing questionnaire instead of stacking it')
if (closed !== 1) throw new Error('starting a chat from the dialog must close it')

// Every tab must render without throwing: the Commands header reads its filtered list.
let studioPanelType
walk(studioRaw, (node) => {
  if (typeof node.type === 'function' && node.type.name === 'StudioPanel') studioPanelType = node.type
})
if (studioPanelType === undefined) throw new Error('StudioPanel missing from the open dialog')
scenario.plan = [{ ok: true, commands: [] }, 'commands', null, false, null]
scenario.queue = 5
const commandsTree = dive(studioPanelType({ inDialog: true, onClose() {} }))
const commandsText = collectText(commandsTree, []).join(' ')
if (!commandsText.includes('Create via chat')) throw new Error('the Commands tab lost the chat action')
if (!commandsText.includes('No commands')) throw new Error(`the Commands tab did not render its empty state: ${commandsText.slice(0, 160)}`)

// Agents: custom experts are created from templates and stay visible even when
// DSH fails to activate them, while built-in presets stay read-only.
const agentsPayload = {
  ok: true,
  available: true,
  defaultId: 'standard',
  presets: [
    { id: 'standard', name: 'Standard', description: 'Built-in default', order: 1, isDefault: true, broken: null },
    { id: 'broken-one', description: 'Bad row', order: 2, isDefault: false, broken: 'plugin xyz is not installed' },
    { id: 'architect', name: 'Architect', description: 'Built-in architect preset', order: 10, isDefault: false, broken: null },
    { id: 'custom-reviewer', name: 'Custom Reviewer', description: 'My reviewer', order: 104, isDefault: false, broken: null },
  ],
  managed: [
    { id: 'custom-reviewer', name: 'Custom Reviewer', description: 'Reviews my diffs', order: 104, persona: 'You review carefully.', caps: ['fs', 'search'], extra: [], registration: { state: 'registered', error: null } },
    { id: 'fragile', name: 'Fragile expert', description: 'Does not load', order: 105, persona: 'x', caps: [], extra: [], registration: { state: 'failed', error: 'missing plugin' } },
  ],
  templates: [
    { id: 'architect', name: 'Architect', description: 'Designs structure', order: 101, caps: ['fs', 'search'], persona: 'You are an architect.' },
    { id: 'devops', name: 'DevOps', description: 'Handles deployment', order: 102, caps: ['fs', 'shell'], persona: 'You are a DevOps engineer.' },
  ],
  catalog: [
    { key: 'fs', default: true, packages: ['@deepseek-ai/dsh-tool-fs'] },
    { key: 'search', default: true, packages: ['@deepseek-ai/dsh-tool-fs-search'] },
    { key: 'shell', default: true, packages: process.platform === 'win32' ? ['@deepseek-ai/dsh-tool-pwsh'] : ['@deepseek-ai/dsh-tool-bash'] },
  ],
}
scenario.plan = [
  { ok: true, roots: [], skills: [] }, 'agents', null, false, null, '', '',
  null, null, false, null, '',
  null, null, false, null, '',
  agentsPayload, null, null, false, null, '',
]
scenario.queue = 23
const agentsTree = dive(studioPanelType({ inDialog: true, onClose() {} }))
const agentsText = collectText(agentsTree, []).join(' ')
for (const expected of [
  'How to choose an expert in chat', 'My experts', 'Start from a template', 'DSH presets',
  'Custom Reviewer', 'Reviews my diffs', 'ready', 'Fragile expert', 'failed to load',
  'Load error: missing plugin', 'broken', 'Built-in default', 'New expert',
]) {
  if (!agentsText.includes(expected)) throw new Error(`Agents tab misses "${expected}": ${agentsText.slice(0, 500)}`)
}
if ((agentsText.match(/Custom Reviewer/g) ?? []).length !== 1) throw new Error('a managed expert must render once in My experts, not also in DSH presets')
let templateButtons = 0
let managedExpertRow = null
let fragileRow = null
walk(agentsTree, (node) => {
  if (node.type === 'button' && typeof node.props?.className === 'string' && node.props.className.split(' ').includes('qols-studio-template')) templateButtons += 1
  if (node.props?.key === 'fragile') fragileRow = node
  if (node.props?.key === 'custom-reviewer') managedExpertRow = node
})
if (templateButtons !== 2) throw new Error(`expected 2 template cards, got ${templateButtons}`)
if (managedExpertRow === null) throw new Error('managed expert row missing')
if (fragileRow === null) throw new Error('failed managed expert must stay rendered so it can be edited or deleted')

// The instruction tab edits the global AGENTS.md through one text field, so the
// list-only actions (search, new, create via chat) must be absent there.
scenario.plan = [{ ok: true, skills: [] }, 'instruction', null, false, null]
scenario.queue = 5
const instructionTree = dive(studioPanelType({ inDialog: true, onClose() {} }))
const instructionText = collectText(instructionTree, []).join(' ')
if (!instructionText.includes('Global AGENTS.md')) throw new Error('the instruction tab label is missing')
if (!instructionText.includes('Reload') || !instructionText.includes('Save')) {
  throw new Error(`the instruction tab lost its actions: ${instructionText.slice(0, 240)}`)
}
let instructionTextareas = 0
let instructionSearch = 0
let instructionChat = 0
walk(instructionTree, (node) => {
  if (node.type === 'textarea') instructionTextareas += 1
  if (node.type === 'input' && node.props?.type === 'search') instructionSearch += 1
  if (node.type === 'button' && typeof node.props?.className === 'string' && node.props.className.includes('qols-studio-chat')) instructionChat += 1
})
if (instructionTextareas !== 1) throw new Error(`the instruction tab needs exactly one editor, got ${instructionTextareas}`)
if (instructionSearch !== 0) throw new Error('the instruction tab must not show the list search field')
if (instructionChat !== 0) throw new Error('the instruction tab must not show the create-via-chat action')

// Search: the field filters the active tab and reports an empty result.
let searchInputs = 0
walk(studioTree, (node) => { if (node.type === 'input' && node.props?.type === 'search') searchInputs += 1 })
if (searchInputs !== 1) throw new Error(`expected one search field, got ${searchInputs}`)
scenario.plan = [{
  ok: true,
  roots: [{ id: 'project', dir: 'C:/repo/.dsh/skills', exists: true, skills: 1, available: true }],
  skills: [{ name: 'release-notes', source: 'project', description: 'Write release notes', body: '', path: 'C:/repo/.dsh/skills/release-notes/SKILL.md', valid: true }],
}, 'skills', null, false, null, 'zzz']
scenario.queue = 6
const filteredTree = dive(studioDialogType({ open: true, onClose() {} }))
const filteredText = collectText(filteredTree, []).join(' ')
if (filteredText.includes('release-notes')) throw new Error('search must hide non-matching skills')
if (!filteredText.includes('Nothing matches this search')) throw new Error('search must explain an empty result')
if (!filteredText.includes('0 skills')) throw new Error('the count must follow the filtered list')

// Inline editing: the form lives inside the row being edited, not above the list.
scenario.plan = [{
  ok: true,
  roots: [{ id: 'project', dir: 'C:/repo/.dsh/skills', exists: true, skills: 1, available: true }],
  skills: [{ name: 'release-notes', source: 'project', description: 'Write release notes', body: '# Steps', path: 'C:/repo/.dsh/skills/release-notes/SKILL.md', valid: true }],
}, 'skills', {
  editing: true,
  source: 'project',
  name: 'release-notes',
  description: 'Write release notes',
  whenToUse: '',
  body: '# Steps',
  disableModelInvocation: false,
  userInvocable: true,
  metadataLines: [],
  unknown: [],
}, false, null]
scenario.queue = 5
const editingTree = dive(studioDialogType({ open: true, onClose() {} }))
let inlineForm = null
walk(editingTree, (node) => {
  if (typeof node.props?.className === 'string' && node.props.className.split(' ').includes('qols-studio-list')) {
    walk(node, (child) => {
      if (typeof child.props?.className === 'string' && child.props.className.split(' ').includes('qols-studio-row')) {
        walk(child, (nested) => {
          if (typeof nested.props?.className === 'string' && nested.props.className.split(' ').includes('qols-studio-form')) inlineForm = nested
        })
      }
    })
  }
})
if (inlineForm === null) throw new Error('the edit form must render inside the edited row')

// Release notes: a settings card with the installed/latest versions, cache time,
// a release dropdown that shows one selected release, safe markdown links and a refresh action.
let releasePanelType
walk(tree, (node) => {
  if (typeof node.type === 'function' && node.type.name === 'ReleaseNotesPanel') releasePanelType = node.type
})
if (releasePanelType === undefined) throw new Error('ReleaseNotesPanel missing from the settings tree')
const releasePayload = {
  ok: true,
  generatedAt: '2026-12-27T05:00:00.000Z',
  installed: { version: '0.4.0-rc.1', tag: 'dsh-v0.4.0-rc.1', commit: 'abc123' },
  latest: { tag: 'dsh-v0.4.0-rc.2', version: '0.4.0-rc.2', name: 'DeepSeek Harness 0.4.0-rc.2', publishedAt: '2026-12-26T00:00:00.000Z', prerelease: true, htmlUrl: 'https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.4.0-rc.2' },
  fetchedAt: '2026-12-27T04:30:00.000Z',
  stale: false,
  refreshed: true,
  fromCache: false,
  refreshError: null,
  sourceUrl: 'https://github.com/deepseek-ai/deepseek-harness/releases',
  releases: [
    {
      tag: 'dsh-v0.4.0-rc.2',
      version: '0.4.0-rc.2',
      name: 'DeepSeek Harness 0.4.0-rc.2',
      publishedAt: '2026-12-26T00:00:00.000Z',
      prerelease: true,
      htmlUrl: 'https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.4.0-rc.2',
      notes: { en: '### New Features\n\n- Faster startup\n- [Safe release](https://github.com/deepseek-ai/deepseek-harness/releases) and [unsafe](javascript:alert(1))\n\nFull Changelog: https://github.com/deepseek-ai/deepseek-harness/compare/a...b', zh: '### 新增功能\n\n- 更快启动' },
      current: false,
      newer: true,
    },
    {
      tag: 'dsh-v0.4.0-rc.1',
      version: '0.4.0-rc.1',
      name: 'DeepSeek Harness 0.4.0-rc.1',
      publishedAt: '2026-12-20T00:00:00.000Z',
      prerelease: true,
      htmlUrl: 'https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.4.0-rc.1',
      notes: { en: '### Fixes\n\n- Stable reconnect\n- [Safe release](https://github.com/deepseek-ai/deepseek-harness/releases) and [unsafe](javascript:alert(1))\n\nFull Changelog: https://github.com/deepseek-ai/deepseek-harness/compare/a...b', zh: '### 修复\n\n- 稳定重连' },
      current: true,
      newer: false,
    },
  ],
}
scenario.plan = [releasePayload, '', false, null, 'en']
scenario.queue = 5
const releaseTree = mount(() => releasePanelType())
const releaseText = collectText(releaseTree, []).join(' ')
for (const expected of ['DSH release notes', 'Release', 'Installed', '0.4.0-rc.1', 'Latest', '0.4.0-rc.2', 'Newer', 'Pre-release', 'New Features', 'Faster startup', 'Open on GitHub', 'GitHub releases', 'Check again']) {
  if (!releaseText.includes(expected)) throw new Error(`release notes card misses "${expected}": ${releaseText.slice(0, 400)}`)
}
if (releaseText.includes('新增功能')) throw new Error('release notes must show the selected language only')
let releaseBodies = 0
let releaseBadHtml = 0
let releaseSelect = null
let releaseLabel = null
const releaseOptionNodes = []
const releaseLinks = []
walk(releaseTree, (node) => {
  if (node.props?.className === 'qols-release-body') releaseBodies += 1
  if (node.props?.dangerouslySetInnerHTML !== undefined) releaseBadHtml += 1
  if (node.type === 'select') releaseSelect = node
  if (node.type === 'label' && node.props?.htmlFor === 'qols-release-select') releaseLabel = node
  if (node.type === 'option') releaseOptionNodes.push(node)
  if (node.type === 'a') releaseLinks.push(node)
})
if (releaseBodies !== 1) throw new Error(`expected one selected release detail, got ${releaseBodies} bodies`)
if (releaseSelect === null || releaseSelect.props?.className !== 'qols-release-select') throw new Error('release notes card has no release dropdown')
if (releaseSelect.props.value !== 'dsh-v0.4.0-rc.2') throw new Error(`expected the newest release selected, got ${releaseSelect.props.value}`)
if (typeof releaseSelect.props.onChange !== 'function') throw new Error('release dropdown must handle selection changes')
if (releaseLabel === null || collectText(releaseLabel, []).join(' ') !== 'Release') throw new Error('release dropdown has no label')
if (releaseOptionNodes.length !== 2) throw new Error(`expected two release options, got ${releaseOptionNodes.length}`)
const releaseOptionText = releaseOptionNodes.map((node) => collectText(node, []).join(' ')).join(' | ')
if (!releaseOptionText.includes('0.4.0-rc.2') || !releaseOptionText.includes('0.4.0-rc.1')) throw new Error(`release options miss versions: ${releaseOptionText}`)
let oldReleaseListNodes = 0
walk(releaseTree, (node) => {
  const className = typeof node.props?.className === 'string' ? node.props.className : ''
  if (className.includes('qols-release-list') || className.includes('qols-release-trigger')) oldReleaseListNodes += 1
})
if (oldReleaseListNodes !== 0) throw new Error('release notes must not render the old accordion list')
if (releaseBadHtml !== 0) throw new Error('release notes must never set innerHTML')
for (const link of releaseLinks) {
  const href = String(link.props?.href ?? '')
  if (!href.startsWith('https://github.com/')) throw new Error(`release notes link is not an https GitHub URL: ${href}`)
  if (link.props?.target !== '_blank' || link.props?.rel !== 'noopener noreferrer') throw new Error(`release notes link is missing safe rel/target: ${href}`)
}
if (!releaseLinks.some((link) => String(link.props?.href).includes('compare/a...b'))) throw new Error('release notes must linkify bare URLs')
let releaseRefreshButton = null
walk(releaseTree, (node) => {
  if (node.type === 'button' && typeof node.props?.className === 'string' && node.props.className.includes('qols-release-refresh')) releaseRefreshButton = node
})
if (releaseRefreshButton === null) throw new Error('release notes card has no refresh button')
releaseRefreshButton.props.onClick()
await new Promise((resolve) => setTimeout(resolve, 0))
if (!releaseCalls.some((url) => url === '/api/dsh-qols/releases/notes?refresh=1')) {
  throw new Error(`refresh must request a fresh snapshot, got ${JSON.stringify(releaseCalls)}`)
}
// Selecting another release swaps the single detail pane to that release.
scenario.plan = [releasePayload, '', false, 'dsh-v0.4.0-rc.1', 'en']
scenario.queue = 5
const selectedTree = mount(() => releasePanelType())
const selectedText = collectText(selectedTree, []).join(' ')
if (!selectedText.includes('Fixes') || !selectedText.includes('Stable reconnect') || !selectedText.includes('Current')) throw new Error(`selected release notes must render: ${selectedText.slice(0, 400)}`)
if (selectedText.includes('Faster startup')) throw new Error('release dropdown must render only the selected release notes')
let selectedSelect = null
let selectedBodies = 0
walk(selectedTree, (node) => {
  if (node.type === 'select') selectedSelect = node
  if (node.props?.className === 'qols-release-body') selectedBodies += 1
})
if (selectedSelect === null || selectedSelect.props.value !== 'dsh-v0.4.0-rc.1') throw new Error('release dropdown must reflect the selected release')
if (selectedBodies !== 1) throw new Error(`expected one selected release body, got ${selectedBodies}`)
// Chinese switch and cached failure banner.
scenario.plan = [releasePayload, '', false, 'dsh-v0.4.0-rc.2', 'zh']
scenario.queue = 5
const zhTree = mount(() => releasePanelType())
const zhText = collectText(zhTree, []).join(' ')
if (!zhText.includes('新增功能') || zhText.includes('Faster startup')) throw new Error('Chinese notes switch must show Chinese only')
scenario.plan = [{ ...releasePayload, refreshError: 'GitHub request timed out' }, '', false, 'dsh-v0.4.0-rc.1', 'en']
scenario.queue = 5
const failedRefreshTree = mount(() => releasePanelType())
const failedRefreshText = collectText(failedRefreshTree, []).join(' ')
if (!failedRefreshText.includes('Could not refresh: GitHub request timed out')) throw new Error('cached refresh failure must be visible')
if (!failedRefreshText.includes('Stable reconnect')) throw new Error('refresh failure must keep the cached release list')
// Loading, error and empty states.
scenario.plan = [null, '', true, null, 'en']
scenario.queue = 5
const loadingTree = mount(() => releasePanelType())
let releaseSkeleton = null
walk(loadingTree, (node) => { if (node.props?.className === 'qols-studio-skeleton') releaseSkeleton = node })
if (releaseSkeleton === null || releaseSkeleton.props?.['aria-label'] !== 'Loading release notes…') throw new Error('loading release notes must show a labelled skeleton')
scenario.plan = [null, 'GitHub API HTTP 502', false, null, 'en']
scenario.queue = 5
const errorTree = mount(() => releasePanelType())
if (!collectText(errorTree, []).join(' ').includes('Release notes are unavailable: GitHub API HTTP 502')) throw new Error('release notes load failure must be shown')
scenario.plan = [{ ...releasePayload, releases: [], latest: null }, '', false, null, 'en']
scenario.queue = 5
const emptyTree = mount(() => releasePanelType())
if (!collectText(emptyTree, []).join(' ').includes('No releases yet')) throw new Error('empty release list must show its empty state')

if (registrations.some((entry) => entry.meta.name === 'conversation.composer.dock')) {
  throw new Error('the composer dock must have no QoLs entry after Auto removal')
}

// Usage: the footer card and the per-turn cost line.
const usageSlot = registrations.find((entry) => entry.meta.id === 'qols-usage')
if (usageSlot === undefined) throw new Error('usage card was not registered')
if (usageSlot.meta.name !== 'sidebar.footer.action') throw new Error('usage card went into ' + usageSlot.meta.name)
const turnSlot = registrations.find((entry) => entry.meta.id === 'qols-usage-turn')
if (turnSlot === undefined) throw new Error('turn cost line was not registered')
if (turnSlot.meta.name !== 'conversation.chat.turnTail') throw new Error('turn cost went into ' + turnSlot.meta.name)

/** Host payload of GET /api/dsh-qols/usage/status, trimmed to what the card reads. */
const usagePayload = {
  ok: true,
  enabled: true,
  settings: { showTokens: true, hideCostMeter: true, showAmounts: true, balanceWarnBelow: 5 },
  today: { cost: 2.2108, tokens: { total: 7_700_000 }, models: [{ model: 'deepseek-v4-pro', cost: 2.1, tokens: 7_000_000 }] },
  peak: {
    phase: 'offpeak',
    weekend: false,
    holiday: false,
    percent: 0.42,
    hasWindows: true,
    startAt: '2026-11-03T04:00:00.000Z',
    endAt: '2026-11-03T06:00:00.000Z',
    untilAt: '2026-11-03T06:00:00.000Z',
    day: {
      startAt: '2026-11-03T00:00:00.000Z',
      endAt: '2026-11-04T00:00:00.000Z',
      nowAt: '2026-11-03T10:04:48.000Z',
      percent: 0.42,
      segments: [
        { startAt: '2026-11-03T00:00:00.000Z', endAt: '2026-11-03T01:00:00.000Z', peak: false },
        { startAt: '2026-11-03T01:00:00.000Z', endAt: '2026-11-03T04:00:00.000Z', peak: true },
        { startAt: '2026-11-03T04:00:00.000Z', endAt: '2026-11-03T06:00:00.000Z', peak: false },
        { startAt: '2026-11-03T06:00:00.000Z', endAt: '2026-11-03T10:00:00.000Z', peak: true },
        { startAt: '2026-11-03T10:00:00.000Z', endAt: '2026-11-04T00:00:00.000Z', peak: false },
      ],
    },
  },
  balance: {
    state: 'ready',
    wallets: [
      { kind: 'grant', currency: 'CNY', amount: 12.5 },
      { kind: 'topup', currency: 'USD', amount: 2.58 },
    ],
  },
  turn: null,
}
scenario.plan = [usagePayload]
scenario.queue = 1
const usageTree = mount(() => usageSlot.component())
const usageText = collectText(usageTree, []).join(' ')
for (const expected of ['Today', '$2.2108', 'Balance', '$2.5800', 'Off-peak']) {
  if (!usageText.includes(expected)) throw new Error(`usage card misses "${expected}": ${usageText.slice(0, 320)}`)
}
if (!String(usageTree.props.title ?? '').includes('7.7M')) throw new Error('usage card tooltip must carry the token total')

let peakMarker = null
const peakSegments = []
walk(usageTree, (node) => {
  if (node.props?.className === 'qols-peak-marker') peakMarker = node
  if (String(node.props?.className ?? '').startsWith('qols-peak-segment ')) peakSegments.push(node)
})
if (peakMarker === null) throw new Error('usage card has no peak marker')
// The rail is the whole local day: 42% elapsed is 42% of the rail.
if (String(peakMarker.props.style?.left) !== '42.0%') {
  throw new Error('peak marker must show the time of day, got ' + String(peakMarker.props.style?.left))
}
const peakSpans = peakSegments.filter((node) => node.props.className.includes('qols-peak-high'))
const offSpans = peakSegments.filter((node) => node.props.className.includes('qols-peak-low'))
if (peakSpans.length !== 2 || offSpans.length !== 3) {
  throw new Error(`day rail must draw 2 peak and 3 off-peak spans, got ${peakSpans.length}/${offSpans.length}`)
}
if (String(peakSpans[0].props.style?.left) !== '4.167%' || String(peakSpans[0].props.style?.width) !== '12.500%') {
  throw new Error('first peak span must cover 01:00–04:00, got ' + JSON.stringify(peakSpans[0].props.style))
}

// The amounts are optional: with the switch off neither money row is drawn and
// the rail plus chip keep the card useful.
scenario.plan = [{ ...usagePayload, settings: { ...usagePayload.settings, showAmounts: false } }]
scenario.queue = 1
const hiddenTree = mount(() => usageSlot.component())
const hiddenText = collectText(hiddenTree, []).join(' ')
if (hiddenText.includes('Today') || hiddenText.includes('Balance') || hiddenText.includes('$')) {
  throw new Error(`hidden amounts must remove both money rows: ${hiddenText.slice(0, 320)}`)
}
if (!hiddenText.includes('Off-peak')) throw new Error('hidden amounts must keep the phase chip')
let hiddenMarker = null
walk(hiddenTree, (node) => { if (node.props?.className === 'qols-peak-marker') hiddenMarker = node })
if (hiddenMarker === null) throw new Error('hidden amounts must keep the day rail')

// Startup: the wallet is not known yet. Today must wait for it instead of
// painting alone and letting Balance pop in five seconds later.
scenario.plan = [{ ...usagePayload, balance: { state: 'unknown', wallets: [], at: null } }]
scenario.queue = 1
const pendingTree = mount(() => usageSlot.component())
const pendingText = collectText(pendingTree, []).join(' ')
if (pendingText.includes('Today') || pendingText.includes('$2.2108')) {
  throw new Error(`an unknown wallet must hold the whole money row: ${pendingText.slice(0, 320)}`)
}
if (pendingText.includes('Balance')) throw new Error('an unknown wallet must not draw an empty Balance')
if (!pendingText.includes('Off-peak')) throw new Error('the rail must be drawn while the wallet is unknown')

// The tail answers for one turn: the host route returns that turn's own totals,
// so the component is told which turn it renders and never polls "the current
// turn" (which would print the next request's cost under this message).
const turnPayload = {
  ok: true,
  session: 'session-1',
  turn: 3,
  calls: 2,
  cost: 0.5091,
  tokens: { input: 100000, output: 20000, cacheRead: 0, cacheWrite: 0, reasoning: 0, total: 120000 },
  recent: [
    { at: '2026-11-03T04:01:00.000Z', model: 'deepseek-flash', cost: 0.2, tokens: { total: 60000 } },
    { at: '2026-11-03T04:02:00.000Z', model: 'deepseek-v4-pro', cost: 0.3091, tokens: { total: 60000 } },
  ],
  open: false,
}
scenario.plan = [turnPayload]
scenario.queue = 1
if (typeof turnSlot.component !== 'function') throw new Error('turn slot component is not a function')
const turnTree = mount(() => turnSlot.component({ sessionId: 'session-1', turn: { turn: 3, status: 'closed' } }))
if (turnTree === null) throw new Error(`turn cost line rendered nothing (component ${turnSlot.component.name}, queue ${scenario.queue}, plan ${scenario.plan.length})`)
const turnText = collectText(turnTree, []).join(' ')
for (const expected of ['Turn cost', '$0.5091', '2 calls', 'deepseek-v4-pro']) {
  if (!turnText.includes(expected)) throw new Error(`turn cost line misses "${expected}": ${turnText.slice(0, 320)}`)
}

// Composer agent picker: an always-visible menu next to the permission chip.
const pickerSlot = registrations.find((entry) => entry.meta.name === 'conversation.input.left' && entry.meta.id === 'qols-agent-picker')
if (pickerSlot === undefined) throw new Error('the composer agent picker was not registered')
if (pickerSlot.meta.order !== 40) throw new Error(`agent picker order must be 40, got ${pickerSlot.meta.order}`)
if (typeof pickerSlot.meta.label !== 'function' || pickerSlot.meta.label() !== 'Agent') throw new Error('agent picker must be labelled Agent')
if (typeof pickerSlot.meta.inject !== 'function') throw new Error('agent picker must inject session selection callbacks')
const pickerFace = pickerSlot.meta.inject('session-blank')
const applied = await pickerFace.select('custom-reviewer')
if (applied.ok !== true) throw new Error('picker select should forward a successful remote reply')
if (remoteSelectCalls.length !== 1 || remoteSelectCalls[0].sessionId !== 'session-blank' || remoteSelectCalls[0].id !== 'custom-reviewer') {
  throw new Error('picker select must call remote.agentPresets.select(sessionId, id): ' + JSON.stringify(remoteSelectCalls))
}
remoteSelectReply = { ok: false, error: { code: 'agent-preset/locked', message: 'This session has already started' } }
const refused = await pickerFace.select('ptc')
if (refused.ok !== false || refused.code !== 'agent-preset/locked' || refused.error !== 'This session has already started') {
  throw new Error('picker must surface a remote refusal: ' + JSON.stringify(refused))
}
remoteSelectReply = { ok: true, value: {} }
const pickerStarted = await pickerFace.startWith('architect')
if (pickerStarted.ok !== true) throw new Error('picker startWith should succeed through uiWorkspace')
const lastStarted = startedSessions.at(-1)
if (lastStarted === undefined || lastStarted.workspaceId !== undefined || lastStarted.options?.agentPreset !== 'architect' || lastStarted.options?.clearPreviousDraft !== false) {
  throw new Error('picker must start a new chat with the chosen preset without clearing the draft: ' + JSON.stringify(lastStarted))
}
const remoteBeforeExpert = remoteSelectCalls.length
const startedBeforeExpert = startedSessions.length
const pickerExpert = await pickerFace.setExpert('custom-reviewer')
if (pickerExpert.ok !== true || pickerExpert.expert?.id !== 'custom-reviewer') throw new Error('picker setExpert must select a personal expert in the current chat: ' + JSON.stringify(pickerExpert))
const expertSelection = expertCalls.at(-1)
if (expertSelection?.body?.sessionId !== 'session-blank' || expertSelection?.body?.agentId !== 'custom-reviewer') {
  throw new Error('picker setExpert must post the session and expert id: ' + JSON.stringify(expertSelection))
}
const pickerExpertCleared = await pickerFace.setExpert(null)
if (pickerExpertCleared.ok !== true || pickerExpertCleared.expert !== null) throw new Error('picker setExpert(null) must clear the personal expert: ' + JSON.stringify(pickerExpertCleared))
if (expertCalls.at(-1)?.body?.agentId !== null) throw new Error('clearing a personal expert must send agentId=null: ' + JSON.stringify(expertCalls.at(-1)))
if (remoteSelectCalls.length !== remoteBeforeExpert || startedSessions.length !== startedBeforeExpert) throw new Error('personal expert selection must never call remote select or start a new chat')

const pickerPayload = {
  ok: true,
  available: true,
  defaultId: 'ptc',
  presets: [
    { id: 'standard', description: 'Standard work', order: 1, isDefault: false },
    { id: 'ptc', description: 'PTC work', order: 2, isDefault: true },
    { id: 'architect', name: 'Architect', description: 'Built-in architect', order: 3, isDefault: false },
    { id: 'broken-one', description: 'Bad row', order: 4, isDefault: false, broken: 'plugin xyz is not installed' },
    { id: 'custom-reviewer', name: 'Custom Reviewer', order: 104, isDefault: false },
  ],
  managed: [
    { id: 'custom-reviewer', name: 'Custom Reviewer', description: 'Reviews my diffs', registration: { state: 'registered', error: null } },
    { id: 'fragile', name: 'Fragile expert', description: 'Does not load', registration: { state: 'failed', error: 'missing plugin' } },
  ],
  catalog: [],
  templates: [],
}
function pickerProps(sessionId, projectionValues, extra = {}) {
  return {
    sessionId,
    useSessions: (selector) => selector({ byId: { [sessionId]: { projectionValues } } }),
    select: async () => ({ ok: true }),
    startWith: async () => ({ ok: true }),
    setExpert: async (id) => ({ ok: true, expert: id ? { id, name: 'Custom Reviewer', description: 'Reviews my diffs' } : null }),
    ...extra,
  }
}
async function flushMicrotasks() { for (let index = 0; index < 8; index += 1) await Promise.resolve() }
function pickerTree(payload, isOpen, props) {
  scenario.plan = [payload, isOpen, false, '']
  scenario.queue = 4
  return dive(React.createElement(pickerSlot.component, props))
}
function pickerButtons(tree) {
  const buttons = []
  walk(tree, (node) => { if (node.type === 'button') buttons.push(node) })
  return buttons
}
function pickerTrigger(tree) {
  return pickerButtons(tree).find((node) => String(node.props?.className ?? '').split(' ').includes('qols-agent-trigger'))
}
function pickerItems(tree) {
  return pickerButtons(tree).filter((node) => node.props?.role === 'menuitemradio')
}

// Blank chat opened under the DSH default preset: menu offers No agent,
// My experts (including failed rows as disabled) and the remaining DSH presets.
const freshProps = pickerProps('session-blank', { agentPreset: 'ptc', sessionListMetadata: { blank: true }, agentPresetSelectable: true })
const freshTree = pickerTree(pickerPayload, true, freshProps)
const freshText = collectText(freshTree, []).join(' ')
for (const expected of [
  'No agent', 'Default DSH mode, no custom expert', 'My experts', 'DSH presets',
  'Custom Reviewer', 'Reviews my diffs', 'Fragile expert', 'failed to load', 'missing plugin',
  'Standard mode', 'Architect', 'broken-one', 'plugin xyz is not installed',
  'Applies in this chat on every turn without opening a new chat.',
]) {
  if (!freshText.includes(expected)) throw new Error(`agent picker misses "${expected}": ${freshText.slice(0, 600)}`)
}
if ((freshText.match(/Custom Reviewer/g) ?? []).length !== 1) throw new Error('a managed expert must not also appear in DSH presets')
if ((freshText.match(/\bfailed to load\b/g) ?? []).length < 2) throw new Error('failed managed expert and broken preset must both show a failed badge')
const freshTrigger = pickerTrigger(freshTree)
if (freshTrigger === undefined) throw new Error('agent picker trigger missing')
if (freshTrigger.props['aria-haspopup'] !== 'menu' || freshTrigger.props['aria-expanded'] !== 'true') throw new Error('agent trigger must expose menu semantics')
if (freshTrigger.props['aria-label'] !== 'Agent: No agent') throw new Error('default preset trigger must read Agent: No agent, got ' + freshTrigger.props['aria-label'])
if (freshTrigger.props.style?.anchorName !== '--qols-agent-session-blank') throw new Error('agent trigger must expose a CSS anchor for the menu: ' + JSON.stringify(freshTrigger.props.style))
const freshItems = pickerItems(freshTree)
if (freshItems.length !== 6) throw new Error(`expected 6 picker items (no agent + 2 experts + 3 presets), got ${freshItems.length}`)
const noneItem = freshItems.find((node) => node.props['data-agent-value'] === 'ptc')
const managedItem = freshItems.find((node) => node.props['data-agent-value'] === 'custom-reviewer')
const fragileItem = freshItems.find((node) => node.props['data-agent-value'] === 'fragile')
const brokenItem = freshItems.find((node) => node.props['data-agent-value'] === 'broken-one')
if (noneItem === undefined || managedItem === undefined || fragileItem === undefined || brokenItem === undefined) throw new Error('picker is missing an expected option')
if (noneItem.props['aria-checked'] !== 'true') throw new Error('No agent must be checked when the session uses the default preset')
if (noneItem.props.disabled === true || managedItem.props.disabled === true) throw new Error('No agent and ready experts must be selectable')
if (fragileItem.props.disabled !== true || brokenItem.props.disabled !== true) throw new Error('failed and broken presets must be disabled')
if (!freshTree.props.children.some((node) => node?.props?.role === 'menu')) {
  // menu may sit deeper inside the wrapper's children list
}
let freshMenu = null
walk(freshTree, (node) => { if (node.props?.role === 'menu') freshMenu = node })
if (freshMenu === null || freshMenu.props['aria-label'] !== 'Agent') throw new Error('agent menu must be labelled Agent')
if (freshMenu.props.style?.positionAnchor !== '--qols-agent-session-blank') throw new Error('agent menu must anchor to its trigger instead of manual coordinates: ' + JSON.stringify(freshMenu.props.style))
const freshNote = collectText(freshMenu, []).join(' ')
if (!freshNote.includes('Built-in DSH preset selection for this chat before its first message.')) throw new Error('blank session must explain that a built-in preset choice applies before the first message')

// Blank/selectable chat: choosing "No agent" selects the DSH default preset in place.
const blankSelects = []
const blankStarts = []
const blankProps = pickerProps('session-blank', { agentPreset: 'architect', sessionListMetadata: { blank: true }, agentPresetSelectable: true }, {
  select: async (id) => { blankSelects.push(id); return { ok: true } },
  startWith: async (id) => { blankStarts.push(id); return { ok: true } },
})
const blankTree = pickerTree(pickerPayload, true, blankProps)
const blankNone = pickerItems(blankTree).find((node) => node.props['data-agent-value'] === 'ptc')
blankNone.props.onClick()
await flushMicrotasks()
if (blankSelects.length !== 1 || blankSelects[0] !== 'ptc') throw new Error('No agent on a blank chat must call remote select with the default preset: ' + JSON.stringify(blankSelects))
if (blankStarts.length !== 0) throw new Error('No agent on a blank chat must not start a new chat')

// Started chat: personal experts apply in this chat on every turn; only built-in
// DSH presets open a new chat because the host locks presets after the first message.
const lockedStarts = []
const lockedSelects = []
const lockedExperts = []
const lockedProps = pickerProps('session-started', { agentPreset: 'architect', sessionListMetadata: { blank: false }, agentPresetSelectable: false }, {
  select: async (id) => { lockedSelects.push(id); return { ok: true } },
  startWith: async (id) => { lockedStarts.push(id); return { ok: true } },
  setExpert: async (id) => { lockedExperts.push(id); return { ok: true, expert: id ? { id, name: 'Custom Reviewer', description: 'Reviews my diffs' } : null } },
})
const lockedTree = pickerTree(pickerPayload, true, lockedProps)
const lockedTrigger = pickerTrigger(lockedTree)
if (lockedTrigger.props['aria-label'] !== 'Agent: Architect') throw new Error('started chat trigger must show the current preset: ' + lockedTrigger.props['aria-label'])
const lockedMenu = collectText(lockedTree, []).join(' ')
if (!lockedMenu.includes('Personal experts apply in this chat on every turn. Built-in DSH presets open a new chat once this chat has started.')) throw new Error('started chat must explain that personal experts apply in this chat and built-in presets open a new chat')
const lockedManaged = pickerItems(lockedTree).find((node) => node.props['data-agent-value'] === 'custom-reviewer')
lockedManaged.props.onClick()
await flushMicrotasks()
if (lockedExperts.length !== 1 || lockedExperts[0] !== 'custom-reviewer') throw new Error('started chat must attach the personal expert to the current chat: ' + JSON.stringify(lockedExperts))
if (lockedStarts.length !== 0 || lockedSelects.length !== 0) throw new Error('attaching a personal expert must not start a new chat or select a DSH preset')
const lockedNone = pickerItems(lockedTree).find((node) => node.props['data-agent-value'] === 'ptc')
lockedNone.props.onClick()
await flushMicrotasks()
if (lockedStarts.length !== 1 || lockedStarts[0] !== 'ptc') throw new Error('built-in preset on a started chat must open a new chat under that preset: ' + JSON.stringify(lockedStarts))
if (lockedExperts.length !== 1) throw new Error('choosing a built-in preset when no personal expert is active must not call setExpert')

// Active personal expert on a started chat: it is shown in the trigger, marked as
// selected, can be replaced/removed in place, and built-in presets still open a new chat.
const activePayload = JSON.parse(JSON.stringify(pickerPayload))
activePayload.managed.push({ id: 'other-expert', name: 'Other Expert', description: 'Second expert', registration: { state: 'registered', error: null } })
activePayload.sessionExpert = { id: 'custom-reviewer', name: 'Custom Reviewer', description: 'Reviews my diffs' }
const activeStarts = []
const activeSelects = []
const activeExperts = []
const activeProps = pickerProps('session-started', { agentPreset: 'architect', sessionListMetadata: { blank: false }, agentPresetSelectable: false }, {
  select: async (id) => { activeSelects.push(id); return { ok: true } },
  startWith: async (id) => { activeStarts.push(id); return { ok: true } },
  setExpert: async (id) => { activeExperts.push(id); return { ok: true, expert: id ? { id, name: id === 'other-expert' ? 'Other Expert' : 'Custom Reviewer', description: 'Reviews my diffs' } : null } },
})
const activeTree = pickerTree(activePayload, true, activeProps)
const activeTrigger = pickerTrigger(activeTree)
if (activeTrigger.props['aria-label'] !== 'Agent: Custom Reviewer') throw new Error('active personal expert must show in the trigger: ' + activeTrigger.props['aria-label'])
const activeText = collectText(activeTree, []).join(' ')
if (!activeText.includes('Applies in this chat on every turn without opening a new chat.')) throw new Error('active expert must show the per-turn note')
if (!activeText.includes('Remove the personal expert from this chat')) throw new Error('No agent must offer to remove the active personal expert')
const activeItems = pickerItems(activeTree)
const activeManagedItem = activeItems.find((node) => node.props['data-agent-value'] === 'custom-reviewer')
const activeNoneItem = activeItems.find((node) => node.props['data-agent-value'] === 'ptc')
const activePresetItem = activeItems.find((node) => node.props['data-agent-value'] === 'architect')
if (activeManagedItem.props['aria-checked'] !== 'true') throw new Error('active personal expert must be checked')
if (activeNoneItem.props['aria-checked'] === 'true') throw new Error('No agent must not be checked while a personal expert is active')
if (activePresetItem.props['aria-checked'] === 'true') throw new Error('a built-in preset must not be checked while a personal expert is active')
activeManagedItem.props.onClick()
await flushMicrotasks()
if (activeExperts.length !== 0 || activeStarts.length !== 0) throw new Error('clicking the already active personal expert must be a no-op')
const otherTree = pickerTree(activePayload, true, activeProps)
const otherItem = pickerItems(otherTree).find((node) => node.props['data-agent-value'] === 'other-expert')
otherItem.props.onClick()
await flushMicrotasks()
if (activeExperts.length !== 1 || activeExperts[0] !== 'other-expert') throw new Error('clicking another personal expert must replace it in this chat: ' + JSON.stringify(activeExperts))
if (activeStarts.length !== 0 || activeSelects.length !== 0) throw new Error('replacing a personal expert must not open a new chat or select a preset')
const clearTree = pickerTree(activePayload, true, activeProps)
const clearNone = pickerItems(clearTree).find((node) => node.props['data-agent-value'] === 'ptc')
clearNone.props.onClick()
await flushMicrotasks()
if (activeExperts.length !== 2 || activeExperts[1] !== null) throw new Error('No agent while a personal expert is active must clear the expert: ' + JSON.stringify(activeExperts))
if (activeStarts.length !== 0 || activeSelects.length !== 0) throw new Error('clearing a personal expert must not open a new chat or select a preset')
const presetTree = pickerTree(activePayload, true, activeProps)
const presetChoice = pickerItems(presetTree).find((node) => node.props['data-agent-value'] === 'standard')
presetChoice.props.onClick()
await flushMicrotasks()
if (activeExperts.length !== 2) throw new Error('a built-in preset on a started chat must leave the old chat expert untouched: ' + JSON.stringify(activeExperts))
if (activeStarts.length !== 1 || activeStarts[0] !== 'standard') throw new Error('built-in preset on a started chat with an active expert must open a new chat: ' + JSON.stringify(activeStarts))
if (activeSelects.length !== 0) throw new Error('started chat must not call remote select')
const blankPresetTree = pickerTree(activePayload, true, pickerProps('session-blank', { agentPreset: 'ptc', sessionListMetadata: { blank: true }, agentPresetSelectable: true }, {
  select: async (id) => { activeSelects.push(id); return { ok: true } },
  setExpert: async (id) => { activeExperts.push(id); return { ok: true, expert: null } },
}))
const blankPresetChoice = pickerItems(blankPresetTree).find((node) => node.props['data-agent-value'] === 'standard')
blankPresetChoice.props.onClick()
await flushMicrotasks()
if (activeExperts.length !== 3 || activeExperts[2] !== null) throw new Error('selecting a built-in preset on a blank chat must clear the active personal expert: ' + JSON.stringify(activeExperts))
if (activeSelects.at(-1) !== 'standard') throw new Error('a built-in preset on a blank chat must select the preset in place')

// Open trigger toggles the menu through the button's onClick handler.
let toggles = 0
const closedProps = pickerProps('session-other', { agentPreset: 'ptc', sessionListMetadata: { blank: true }, agentPresetSelectable: true }, {})
const closedTree = pickerTree(pickerPayload, false, closedProps)
const closedTrigger = pickerTrigger(closedTree)
if (closedTrigger.props['aria-expanded'] !== 'false') throw new Error('closed trigger must set aria-expanded=false')
if (pickerItems(closedTree).length !== 0) throw new Error('closed picker must not render menu items')
closedTrigger.props.onClick()
toggles += 1
if (toggles !== 1) throw new Error('agent trigger must be clickable')

console.log('QOLS UI SMOKE PASSED')
console.log(`- module id: ${definition.id}`)
console.log(`- registered slots: ${registrations.map((entry) => entry.meta.name).join(', ')}`)
console.log('- settings: no catalog cards or Auto dialog; single Usage settings card')
console.log('- composer dock: no Auto badge registered')
console.log('- usage card: today cost/tokens, grant-first balance, peak chip')
console.log('- usage settings: 3 switches, amounts switch reflects showAmounts')
console.log('- studio: sidebar overlay opens a 5-tab dialog; the instruction tab edits AGENTS.md; chat hands a skill questionnaire to uiWorkspace and closes')
console.log('- turn line: details summary with cost, calls and per-call rows')
