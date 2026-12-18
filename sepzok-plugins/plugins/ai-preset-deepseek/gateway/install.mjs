import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gatewayPreset } from '../../../gateway/lib/chat-protocols.mjs'

const manifest = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../plugin.json'), 'utf8'),
)

export function install() {
  const preset = manifest.preset
  gatewayPreset.baseUrl = () => preset.baseUrl
  gatewayPreset.defaultModel = () => preset.defaultModel
}
