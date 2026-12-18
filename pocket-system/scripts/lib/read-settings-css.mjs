// Concatenated settings stylesheet for tests and scripts that assert on settings.css.
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

function expandCssImports(file, seen = new Set()) {
  if (seen.has(file)) throw new Error(`css @import cycle: ${file}`)
  seen.add(file)
  const text = readFileSync(file, 'utf8')
  return text.replace(
    /@import\s+(?:url\(\s*)?['"]([^'"]+)['"]\s*\)?\s*;?/g,
    (_match, rel) => expandCssImports(resolve(dirname(file), rel), new Set(seen)),
  )
}

/** settings.css with every @import expanded in source order. */
export function readSettingsCss(root = ROOT) {
  return expandCssImports(join(root, 'src/styles/settings.css'))
}