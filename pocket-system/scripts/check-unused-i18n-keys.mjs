/**
 * Unused i18n keys. A key is used when a non-locale source contains the
 * exact quoted literal, or a template prefix (text before the first ${)
 * that the key starts with. Deletes only keys this scan reports.
 *
 * Locale files are the kernel zh/en catalogs plus any i18n directory under
 * plugins/ and packages/. Usage is every tracked product source.
 *
 * Usage: node scripts/check-unused-i18n-keys.mjs
 *        node scripts/check-unused-i18n-keys.mjs --delete
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runRatchet } from './lib/ratchet.mjs'
import { trackedSourceFiles } from './lib/tracked-source.mjs'

const root = new URL('..', import.meta.url).pathname

const SKIP_DIR = new Set([
  'node_modules',
  'dist',
  'build',
  '.git',
  'coverage',
  'tnd',
  'android',
])

const keyRe = /^\s*(?:\/\/.*)?\s*['"]([a-zA-Z][a-zA-Z0-9_.]*)['"]\s*:/

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIR.has(name)) continue
    const abs = join(dir, name)
    const st = statSync(abs)
    if (st.isDirectory()) walk(abs, out)
    else if (/\.(tsx?|mjs|js|json|kt|css)$/.test(name)) out.push(abs)
  }
  return out
}

function isPluginLocale(rel) {
  return (rel.startsWith('plugins/') || rel.startsWith('packages/')) && rel.includes('/i18n/')
}

export function localeFilesIn(rootDir = root) {
  const files = []
  const kernel = join(rootDir, 'src/lib/i18n/locales')
  if (existsSync(kernel)) files.push(...walk(kernel))
  for (const top of ['plugins', 'packages']) {
    const dir = join(rootDir, top)
    if (!existsSync(dir)) continue
    for (const abs of walk(dir)) {
      if (isPluginLocale(relative(rootDir, abs))) files.push(abs)
    }
  }
  return files
}

export function unusedI18nKeys(rootDir = root) {
  const localeFiles = localeFilesIn(rootDir)
  const keys = new Set()
  for (const abs of localeFiles) {
    for (const line of readFileSync(abs, 'utf8').split('\n')) {
      const match = keyRe.exec(line)
      if (match) keys.add(match[1])
    }
  }

  const files = trackedSourceFiles(rootDir, ['.ts', '.tsx', '.mjs', '.js', '.kt', '.css']).filter(
    (rel) => !rel.split('/').some((part) => SKIP_DIR.has(part)),
  )
  const exact = new Set()
  const prefixes = new Set()
  const quoted = /['"`]([a-zA-Z][a-zA-Z0-9_.]*)['"`]/g
  const templatePrefix = /`([^`$]*)\$\{/g
  for (const rel of files) {
    if (rel.startsWith('src/lib/i18n/locales/')) continue
    if (isPluginLocale(rel)) continue
    if (rel === 'scripts/check-unused-i18n-keys.mjs') continue
    const text = readFileSync(join(rootDir, rel), 'utf8')
    for (const match of text.matchAll(quoted)) {
      if (keys.has(match[1])) exact.add(match[1])
    }
    for (const match of text.matchAll(templatePrefix)) {
      const prefix = match[1]
      if (prefix.includes('.') && prefix.length >= 4) prefixes.add(prefix)
    }
  }

  function isUsed(key) {
    if (exact.has(key)) return true
    for (const prefix of prefixes) {
      if (key.startsWith(prefix)) return true
    }
    return false
  }

  return {
    localeFiles,
    keys,
    exact,
    prefixes,
    unused: [...keys].filter((key) => !isUsed(key)).sort(),
  }
}

function main() {
  const doDelete = process.argv.includes('--delete')
  const report = unusedI18nKeys(root)
  console.log(`keys\t${report.keys.size}`)
  console.log(`used-exact\t${report.exact.size}`)
  console.log(`prefixes\t${report.prefixes.size}`)
  console.log(`unused\t${report.unused.length}`)
  for (const key of report.unused) console.log(key)

  if (!doDelete) {
    process.exit(runRatchet('check-unused-i18n-keys', { unusedKeys: report.unused.length }))
  }

  const propStart = /^(\s*)['"]([a-zA-Z][a-zA-Z0-9_.]*)['"]\s*:/
  let removed = 0
  for (const abs of report.localeFiles) {
    const lines = readFileSync(abs, 'utf8').split('\n')
    const next = []
    let skipping = false
    for (const line of lines) {
      const start = propStart.exec(line)
      if (start) {
        skipping = report.unused.includes(start[2])
        if (skipping) {
          removed += 1
          if (/,\s*$/.test(line)) skipping = false
          continue
        }
      } else if (skipping) {
        if (/,\s*$/.test(line)) skipping = false
        continue
      }
      next.push(line)
    }
    writeFileSync(abs, next.join('\n'))
  }
  console.log(`deleted-properties\t${removed}`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main()
