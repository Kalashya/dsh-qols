#!/usr/bin/env node
/**
 * Builds market/index.json — a machine-readable plugin index in the plugin
 * market's format 1, so this repository can be added as an index source in
 * DeepSeek Harness (Plugins → Discover → Index sources) before the plugin is
 * listed in the central catalogue.
 *
 * Every value is derived from package.json and the npm registry metadata for
 * the package version: the publish timestamp is the registry time of that
 * exact version, and the install source is { type: 'npm' }. Nothing is
 * guessed: a version that is not published on npm is a hard error rather than
 * a placeholder, so run this after the npm release is live.
 *
 * Usage: node scripts/build-index.mjs
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const outFile = join(root, 'market', 'index.json')

const repositoryUrl = (pkg.repository?.url ?? '').replace(/^git\+/, '').replace(/\.git$/, '')
if (!/^https:\/\/[^/]+\/[^/]+\/[^/]+$/u.test(repositoryUrl)) {
  console.error(`package.json repository.url must be a https repository URL, got ${JSON.stringify(pkg.repository?.url)}`)
  process.exit(1)
}

const declaredEngine = pkg.engines?.dsh
if (typeof declaredEngine !== 'string' || declaredEngine.trim() === '') {
  console.error('package.json engines.dsh must be a non-empty SemVer range before generating the index')
  process.exit(1)
}

const registry = new URL(process.env.NPM_REGISTRY ?? 'https://registry.npmjs.org')
if (registry.protocol !== 'https:' && registry.protocol !== 'http:') {
  console.error(`NPM_REGISTRY must be an http(s) URL, got ${registry.href}`)
  process.exit(1)
}
const registryBase = registry.href.replace(/\/+$/u, '')

let published
try {
  const response = await fetch(`${registryBase}/${encodeURIComponent(pkg.name)}`, {
    headers: { accept: 'application/json' },
  })
  if (!response.ok) {
    console.error(`npm registry answered HTTP ${response.status} for ${pkg.name}`)
    process.exit(1)
  }
  published = await response.json()
} catch (error) {
  console.error(`could not read npm registry metadata for ${pkg.name}`)
  console.error(String(error.cause?.message ?? error.message).trim())
  process.exit(1)
}

const manifest = published?.versions?.[pkg.version]
if (manifest === undefined || manifest === null) {
  console.error(`${pkg.name}@${pkg.version} is not published on ${registryBase} — publish it before generating the index`)
  process.exit(1)
}
if (manifest.engines?.dsh !== declaredEngine) {
  console.error(
    `published ${pkg.name}@${pkg.version} declares engines.dsh ${JSON.stringify(manifest.engines?.dsh)}, package.json declares ${JSON.stringify(declaredEngine)}`,
  )
  process.exit(1)
}
const publishedAt = Date.parse(published?.time?.[pkg.version])
const publishTimestamp = Math.floor(publishedAt / 1000)
if (!Number.isFinite(publishedAt) || !Number.isInteger(publishTimestamp) || publishTimestamp <= 0) {
  console.error(`npm registry has no valid publish time for ${pkg.name}@${pkg.version}: ${JSON.stringify(published?.time?.[pkg.version])}`)
  process.exit(1)
}

const index = {
  format: 1,
  title: { en: 'QoLs', ru: 'QoLs' },
  description: {
    en: 'Quality-of-life extras for DeepSeek Harness.',
    ru: 'Мелкие удобства для DeepSeek Harness.',
  },
  metadata: {
    categories: {
      interface: { title: { en: 'Interface', ru: 'Интерфейс' } },
      models: { title: { en: 'Models', ru: 'Модели' } },
    },
  },
  plugins: [
    {
      name: pkg.name,
      title: { en: 'QoLs', ru: 'QoLs' },
      description: {
        en: pkg.description,
        ru: 'Auto-модель, которая выбирает модель и уровень рассуждений под задачу, стоимость сессии и Prompt Studio для навыков, команд, правил, пресетов агентов и глобального AGENTS.md.',
      },
      icon: '../icon.svg',
      author: pkg.author?.name ?? 'unknown',
      homepage: pkg.homepage,
      repository: { url: repositoryUrl },
      metadata: {
        category: 'models',
        keywords: pkg.keywords ?? [],
      },
      versions: [
        {
          version: pkg.version,
          publishTimestamp,
          source: { type: 'npm' },
          engines: pkg.engines?.dsh === undefined ? {} : { dsh: pkg.engines.dsh },
        },
      ],
    },
  ],
}

mkdirSync(dirname(outFile), { recursive: true })
writeFileSync(outFile, `${JSON.stringify(index, undefined, 2)}\n`, 'utf8')
console.log(`wrote ${outFile}`)
console.log(`  ${pkg.name}@${pkg.version} from npm (${registryBase}) published ${new Date(publishedAt).toISOString()}`)
