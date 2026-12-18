import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  listRegisteredInvokeStyles,
  prepareArgs,
  applyJsonMap,
} from '../lib/invoke-styles.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const contract = JSON.parse(
  readFileSync(join(root, 'invoke-styles.contract.json'), 'utf8'),
)

describe('invoke-styles contract', () => {
  it('Node registry covers every contract id except mcp_tools_call (MCP path)', () => {
    const registered = new Set(listRegisteredInvokeStyles())
    for (const row of contract.styles) {
      if (row.id === 'mcp_tools_call') continue
      assert.ok(registered.has(row.id), `missing style ${row.id}`)
    }
  })

  it('openai_chat fills default model and rejects baseUrl', () => {
    const prepared = prepareArgs(
      { defaultModel: 'deepseek-v4-flash' },
      { invokeStyle: 'openai_chat' },
      { body: { messages: [{ role: 'user', content: 'hi' }] } },
    )
    assert.equal(prepared.body.model, 'deepseek-v4-flash')
    assert.throws(() =>
      prepareArgs(
        {},
        { invokeStyle: 'openai_chat' },
        { baseUrl: 'https://evil.example', body: { messages: [] } },
      ),
    )
  })

  it('json_map renames fields', () => {
    const prepared = applyJsonMap({ body: { q: 'x' } }, { fields: { q: 'query' } })
    assert.equal(prepared.body.query, 'x')
  })
})
