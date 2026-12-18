/**
 * Frontend size of a plugin's web tree, in bytes of source. A plugin that declares
 * `webBytesMax` (positive integer, bytes) in its plugin.json may not exceed it.
 * Plugins without the field are not measured.
 */
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { loadAllPlugins } from '../plugin-roots.mjs'

const SOURCE = /\.(tsx?|jsx?|css|mjs)$/

function walk(dir, out = []) {
  let names = []
  try {
    names = readdirSync(dir)
  } catch {
    return out
  }
  for (const name of names) {
    if (name === 'node_modules' || name === 'dist') continue
    const full = join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) walk(full, out)
    else if (SOURCE.test(name) && !name.includes('.test.')) out.push(full)
  }
  return out
}

/**
 * Source bytes under one plugin directory's `web/`.
 * @param {string} pluginDir
 */
export function pluginWebBytesOf(pluginDir) {
  let bytes = 0
  for (const file of walk(join(pluginDir, 'web'))) bytes += statSync(file).size
  return bytes
}

/**
 * @param {{ openRoot: string, assemblyRoot?: string | null }} roots
 * @returns {{ errors: string[], hints: string[], measured: Record<string, number> }}
 */
export function pluginWebSizeReport(roots) {
  /** @type {string[]} */
  const errors = []
  /** @type {Record<string, number>} */
  const measured = {}
  for (const plugin of loadAllPlugins(roots).values()) {
    if (plugin.webBytesMax === undefined) continue
    const max = plugin.webBytesMax
    if (!Number.isInteger(max) || max <= 0) {
      errors.push(`${plugin.id} webBytesMax must be a positive integer of bytes, got ${JSON.stringify(max)}`)
      continue
    }
    const bytes = pluginWebBytesOf(plugin.dir)
    measured[plugin.id] = bytes
    if (bytes > max) {
      errors.push(`${plugin.id} web tree is ${bytes} bytes, over webBytesMax ${max}`)
    }
  }
  return { errors, hints: [], measured }
}
