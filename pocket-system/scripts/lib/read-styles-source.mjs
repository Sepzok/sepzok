// Source readers for tests and scripts that assert on split stylesheets.
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

const IMPORT_RE =
  /@import\s+(?:url\(\s*)?['"]([^'"]+)['"]\s*\)?\s*;?/g

/** @import index expanded by concatenating targets in order (no index newlines). */
function readCssImportChain(indexFile) {
  const text = readFileSync(indexFile, 'utf8')
  const base = dirname(indexFile)
  let out = ''
  for (const m of text.matchAll(IMPORT_RE)) {
    out += readFileSync(resolve(base, m[1]), 'utf8')
  }
  return out
}

/** src/styles/components.css with every @import expanded in order. */
export function readComponentsCss(root = ROOT) {
  return readCssImportChain(join(root, 'src/styles/components.css'))
}

/** src/styles/library.css with every @import expanded in order. */
export function readLibraryCss(root = ROOT) {
  return readCssImportChain(join(root, 'src/styles/library.css'))
}

/** src/styles/in-use-home-entry.css with every @import expanded in order
 *  (home sheet, dock, tip, cloud tail). */
export function readInUseHomeCss(root = ROOT) {
  return readCssImportChain(join(root, 'src/styles/in-use-home-entry.css'))
}
