/**
 * Write the native Studio catalog index from catalog.ts.
 * Usage: node --import ./scripts/register-ts-resolve.mjs --experimental-strip-types scripts/sync-platform-examples-index.mjs
 */
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { listPlatformExamples } from '../src/lib/agent/platform-examples/catalog.ts'
import { installChannelSlot } from '../src/lib/capability/query.ts'

installChannelSlot({ capabilities: { 'web.search': 'on' } })

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(
  root,
  'apps/mobile-shell/android/app/src/test/resources/studio/platform-examples-index.json',
)
const rows = listPlatformExamples({ allowHeavy: true }).map(
  ({ id, filename, title, description }) => ({
    id,
    filename,
    title,
    description,
  }),
)
writeFileSync(out, `${JSON.stringify(rows)}\n`)
console.log(`wrote ${rows.length} platform example index rows`)
