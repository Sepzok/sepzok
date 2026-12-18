import { channelConfig } from '../capability/query.ts'
import { developerModeOn } from './developerMode.ts'

/**
 * Advanced-group visibility (设置根「高级」分组与开发者选项页).
 * Temporarily hidden unless the user explicitly enables developer mode
 * (7 taps on app version), until developer/plugin settings migrate to plugins.
 */
export function developerOptionsUnlocked(): boolean {
  return developerModeOn()
}

/**
 * Whether the app update source (manifest URL) is user-editable.
 * Self-hosted channels (no official update hosts) always keep it editable.
 * Official channels only when developer mode is on.
 */
export function updateSourceUserEditable(): boolean {
  return channelConfig().updateHosts.length === 0 || developerModeOn()
}
