import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  ensureBuiltinConnections,
  renameOfficialConnectionIds,
  renameOfficialCredentials,
  SEPZOK_LLM_CONNECTION,
} from '../lib/defaults.mjs'
import { rewriteOfficialConnectionId } from '../lib/official-ids.mjs'

test('rewriteOfficialConnectionId is one-way', () => {
  assert.equal(rewriteOfficialConnectionId('pocket-llm'), 'sepzok-llm')
  assert.equal(rewriteOfficialConnectionId('zaoget-llm'), 'sepzok-llm')
  assert.equal(rewriteOfficialConnectionId('sepzap-llm'), 'sepzok-llm')
  assert.equal(rewriteOfficialConnectionId('sepzok-llm'), 'sepzok-llm')
  assert.equal(rewriteOfficialConnectionId('custom-demo'), 'custom-demo')
})

test('renameOfficialConnectionIds rewrites connections, grants, and refs', () => {
  const config = {
    connections: [
      {
        id: 'pocket-llm',
        credentialRef: 'pocket-llm',
        provider: 'openai_compat',
      },
      {
        id: 'pocket-web',
        credentialRef: 'pocket-web',
        provider: 'pocket_web_search',
      },
    ],
    grants: [
      {
        principal: 'app:demo',
        connectionId: 'pocket-llm',
        capabilities: ['chat_completions'],
      },
    ],
  }
  assert.equal(renameOfficialConnectionIds(config), true)
  assert.deepEqual(
    config.connections.map((c) => c.id),
    ['sepzok-llm', 'sepzok-web'],
  )
  assert.equal(config.connections[0].credentialRef, 'sepzok-llm')
  assert.equal(config.connections[1].provider, 'sepzok_web_search')
  assert.equal(config.grants[0].connectionId, 'sepzok-llm')
  assert.equal(renameOfficialConnectionIds(config), false)
})

test('ensureBuiltinConnections does not insert pocket-* after migrate', () => {
  const config = {
    connections: [{ id: 'pocket-llm', credentialRef: 'pocket-llm', provider: 'openai_compat' }],
    grants: [],
  }
  ensureBuiltinConnections(config)
  const ids = config.connections.map((c) => c.id)
  assert.ok(ids.includes('sepzok-llm'))
  assert.ok(ids.includes('sepzok-web'))
  assert.ok(ids.includes('sepzok-speech'))
  assert.ok(!ids.some((id) => String(id).startsWith('pocket-')))
  assert.equal(
    config.connections.find((c) => c.id === 'sepzok-llm')?.id,
    SEPZOK_LLM_CONNECTION.id,
  )
})

test('renameOfficialCredentials moves pocket-llm key', () => {
  const { creds, changed } = renameOfficialCredentials({
    'pocket-llm': { apiKey: 'k' },
    other: { apiKey: 'x' },
  })
  assert.equal(changed, true)
  assert.deepEqual(creds['sepzok-llm'], { apiKey: 'k' })
  assert.equal(creds['pocket-llm'], undefined)
  assert.deepEqual(creds.other, { apiKey: 'x' })
})
