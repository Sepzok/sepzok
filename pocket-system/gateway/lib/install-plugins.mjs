import { existsSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')

function listedPluginIds() {
  if (!Object.prototype.hasOwnProperty.call(process.env, 'SEPZOK_GATEWAY_PLUGINS')) {
    const dir = join(root, 'plugins')
    if (!existsSync(dir)) return []
    return readdirSync(dir).filter((id) => existsSync(join(dir, id, 'gateway', 'install.mjs'))).sort()
  }
  return process.env.SEPZOK_GATEWAY_PLUGINS.split(',')
    .map((id) => id.trim())
    .filter(Boolean)
}

/** Install gateway hooks for the listed plugins. An unset list installs every plugin that has one. */
export async function installGatewayPlugins() {
  for (const id of listedPluginIds()) {
    const file = join(root, 'plugins', id, 'gateway', 'install.mjs')
    if (!existsSync(file)) continue
    const mod = await import(pathToFileURL(file).href)
    if (typeof mod.install !== 'function') {
      throw new Error(`${id} gateway install has no install function`)
    }
    mod.install()
  }
}
