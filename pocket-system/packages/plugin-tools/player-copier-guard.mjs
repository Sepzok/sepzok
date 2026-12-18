/**
 * Guard for the pack-template source copier. The copier must pick its plugins
 * from the channel named by VITE_CHANNEL_ID and copy each plugin's Android
 * sources, so a player channel cannot be built with someone else's plugin set.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export const PLAYER_COPIER = 'scripts/generate-player-sources.mjs'

/**
 * @param {string} text source of the copier script
 * @returns {string[]} missing mechanisms (empty when the copier is correct)
 */
export function playerCopierMissing(text) {
  const missing = []
  if (!/process\.env\.VITE_CHANNEL_ID/.test(text)) missing.push('reads the channel from VITE_CHANNEL_ID')
  if (!/[Cc]hannel\.plugins/.test(text)) missing.push('takes plugin ids from the channel manifest plugins list')
  if (!/\.androidEntry/.test(text)) missing.push('selects plugins by androidEntry')
  if (!text.includes('android/src/main/kotlin')) missing.push('copies android/src/main/kotlin')
  return missing
}

/**
 * @param {string} openRoot
 * @returns {boolean}
 */
export function playerSourceCopierInstallsModules(openRoot) {
  let text = ''
  try {
    text = readFileSync(join(openRoot, PLAYER_COPIER), 'utf8')
  } catch {
    return false
  }
  return playerCopierMissing(text).length === 0
}
