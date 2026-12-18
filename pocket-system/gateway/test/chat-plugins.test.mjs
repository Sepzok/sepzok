import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { sepzokLlmConnection } from '../lib/defaults.mjs'
import { installGatewayPlugins } from '../lib/install-plugins.mjs'
import { OPENAI_CHAT_COMPLETIONS_PATH } from '../../plugins/ai-protocol-openai/gateway/install.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const preset = JSON.parse(
  readFileSync(join(root, 'plugins/ai-preset-deepseek/plugin.json'), 'utf8'),
).preset

test('a fresh gateway connection stays empty until the listed plugins install', async () => {
  const previous = process.env.SEPZOK_GATEWAY_PLUGINS
  process.env.SEPZOK_GATEWAY_PLUGINS = ''
  try {
    await installGatewayPlugins()
    const empty = sepzokLlmConnection()
    assert.equal(empty.baseUrl, '')
    assert.equal(empty.defaultModel, '')
    assert.equal(empty.routes[0].path, '')
    process.env.SEPZOK_GATEWAY_PLUGINS = 'ai-protocol-openai,ai-preset-deepseek'
    await installGatewayPlugins()
    const filled = sepzokLlmConnection()
    assert.equal(filled.baseUrl, preset.baseUrl)
    assert.equal(filled.defaultModel, preset.defaultModel)
    assert.equal(filled.routes[0].path, OPENAI_CHAT_COMPLETIONS_PATH)
  } finally {
    if (previous === undefined) delete process.env.SEPZOK_GATEWAY_PLUGINS
    else process.env.SEPZOK_GATEWAY_PLUGINS = previous
  }
})
