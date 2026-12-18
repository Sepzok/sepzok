/**
 * Run one plugin method on the mock host. No Android toolchain.
 * Usage: node --import ./scripts/register-ts-resolve.mjs --experimental-strip-types packages/plugin-tools/dev.mjs <id> [method]
 */
import { pathToFileURL } from 'node:url'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPluginHost } from '../plugin-api/src/index.ts'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../..')

export async function runPluginDev(id, method = 'ping') {
  const url = pathToFileURL(join(root, 'plugins', id, 'web/index.ts')).href
  const mod = await import(url)
  if (!mod.plugin) throw new Error(`${id} web/index.ts does not export plugin`)
  const host = createPluginHost([mod.plugin])
  return host.call(id, method, {})
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const id = process.argv[2]
  const method = process.argv[3] || 'ping'
  if (!id) {
    console.error('usage: plugin:dev <id> [method]')
    process.exit(1)
  }
  const result = await runPluginDev(id, method)
  console.log(JSON.stringify(result))
}
