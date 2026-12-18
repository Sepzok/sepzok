/**
 * Write public/app-icons/{id}.svg for each catalog seed.
 * Runtime lists use these as CSS mask-image (any ink color) — no per-cell bake.
 *
 *   node --import ./scripts/register-ts-resolve.mjs --experimental-strip-types \
 *     scripts/generate-app-icon-files.mjs
 */
import { mkdirSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { APP_ICON_IDS, renderAppIconSvg } from '../src/lib/appIcons/catalog.ts'
import { APP_ICON_FILE_INK } from '../src/lib/appIcons/iconFile.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dir = join(root, 'public/app-icons')

mkdirSync(dir, { recursive: true })
const keep = new Set()
for (const id of APP_ICON_IDS) {
  const svg = renderAppIconSvg(
    { kind: 'catalog', id, color: APP_ICON_FILE_INK },
    { size: 64 },
  )
  const name = `${id}.svg`
  writeFileSync(join(dir, name), `${svg}\n`)
  keep.add(name)
}
for (const name of readdirSync(dir)) {
  if (!name.endsWith('.svg')) continue
  if (keep.has(name)) continue
  unlinkSync(join(dir, name))
}
console.log(`wrote ${keep.size} app icon files → public/app-icons`)
