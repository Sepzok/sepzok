// @ts-check
const fs = require('fs')
const path = require('path')
const { spawnSync } = require('child_process')

const REPO_ROOT = path.resolve(__dirname, '../..')

/** @type {Record<string, Record<string, string>> | null} */
let catalogs = null

function loadCatalogs() {
  if (catalogs) return catalogs
  const catalogPath = path.join(REPO_ROOT, 'src/lib/i18n/catalog.ts')
  const r = spawnSync(
    process.execPath,
    [
      '--experimental-strip-types',
      '--input-type=module',
      '-e',
      `import { CATALOGS } from ${JSON.stringify(catalogPath)}
import { readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
const out = { 'zh-CN': { ...CATALOGS['zh-CN'] }, en: { ...CATALOGS.en } }
const pluginsDir = ${JSON.stringify(path.join(REPO_ROOT, 'plugins'))}
for (const id of readdirSync(pluginsDir).sort()) {
  const file = join(pluginsDir, id, 'web/i18n/index.ts')
  if (!existsSync(file)) continue
  const { messages } = await import(file)
  for (const locale of Object.keys(out)) Object.assign(out[locale], messages[locale])
}
process.stdout.write(JSON.stringify(out))`,
    ],
    { encoding: 'utf8', cwd: REPO_ROOT, maxBuffer: 32 * 1024 * 1024 },
  )
  if (r.status !== 0) {
    throw new Error(
      `hostCopy: failed to load catalogs: ${(r.stderr || r.stdout || '').trim()}`,
    )
  }
  catalogs = JSON.parse(r.stdout)
  return catalogs
}

/**
 * @param {'zh-CN' | 'en'} locale
 * @param {string} key
 */
function hostCopy(locale, key) {
  const catalog = loadCatalogs()[locale]
  if (!catalog) {
    throw new Error(`hostCopy: unknown locale ${locale}`)
  }
  const value = catalog[key]
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`hostCopy: missing i18n key ${key} in ${locale}`)
  }
  return value
}

/** @param {string} key */
function assertKeyInBothLocales(key) {
  hostCopy('zh-CN', key)
  hostCopy('en', key)
}

function listHelpSections() {
  const src = fs.readFileSync(
    path.join(REPO_ROOT, 'src/lib/help/catalog.ts'),
    'utf8',
  )
  const block = src.match(
    /const SECTION_ARTICLES:[\s\S]*?= \{([\s\S]*?)\n\}/,
  )
  if (!block) throw new Error('hostCopy: SECTION_ARTICLES not found')
  /** @type {{ id: string, articles: string[] }[]} */
  const sections = []
  const rowRe = /([a-z]+):\s*\[([\s\S]*?)\]/g
  let m
  while ((m = rowRe.exec(block[1]))) {
    const articles = [...m[2].matchAll(/'([^']+)'/g)].map((x) => x[1])
    sections.push({ id: m[1], articles })
  }
  if (!sections.length) throw new Error('hostCopy: no help sections')
  return sections
}

function listHelpArticleIds() {
  return listHelpSections().flatMap((section) => section.articles)
}

module.exports = {
  REPO_ROOT,
  hostCopy,
  assertKeyInBothLocales,
  listHelpSections,
  listHelpArticleIds,
  loadCatalogs,
}
