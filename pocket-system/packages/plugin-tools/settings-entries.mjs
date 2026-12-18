import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const SECTION_ROW = /point:\s*'settings\.section',\s*id:\s*'(plugin:[^']+)',\s*pluginId:\s*'([^']+)'/g

/** Settings sections a plugin contributes, read from its host units. */
export function pluginSettingsSections(pluginsDir, pluginId) {
  const dir = join(pluginsDir, pluginId, 'web', 'host-units')
  if (!existsSync(dir)) return []
  const rows = []
  for (const name of readdirSync(dir).sort()) {
    if (!name.endsWith('.ts')) continue
    const text = readFileSync(join(dir, name), 'utf8')
    for (const match of text.matchAll(SECTION_ROW)) rows.push({ id: match[1], pluginId: match[2] })
  }
  return rows
}

/** Sorted settings section ids a channel shows: exactly what its plugins contribute. */
export function channelSettingsEntries(pluginsDir, channel) {
  const ids = []
  for (const pluginId of channel.plugins) {
    for (const row of pluginSettingsSections(pluginsDir, pluginId)) ids.push(row.id)
  }
  return ids.sort()
}
