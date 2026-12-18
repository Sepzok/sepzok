import test from 'node:test'
import assert from 'node:assert/strict'
import {
  checkInvokePolicy,
  consumeConfirmToken,
  hostSettingsReadOnlyBypass,
  issueConfirmToken,
  listCapabilitiesForPrincipal,
  revokePrincipalGrants,
} from '../lib/policy.mjs'
import { hashArgs } from '../lib/config.mjs'
import {
  SEPZOK_LLM_CONNECTION,
  SEPZOK_SPEECH_CONNECTION,
  publicConnectionView,
} from '../lib/defaults.mjs'

const sampleConfig = {
  connections: [
    {
      id: 'demo',
      type: 'http',
      enabled: true,
      baseUrl: 'https://example.com',
      routes: [
        { name: 'read_x', method: 'GET', path: '/x', readOnly: true },
        { name: 'write_x', method: 'POST', path: '/x', readOnly: false, confirmRequired: true },
      ],
    },
  ],
  grants: [
    {
      principal: 'agent',
      connectionId: 'demo',
      capabilities: ['read_x', 'write_x'],
      enabled: true,
    },
  ],
}

test('denies unknown principal grant', () => {
  const caps = listCapabilitiesForPrincipal(sampleConfig, 'app:unknown')
  assert.equal(caps.length, 0)
})

test('lists granted capabilities', () => {
  const caps = listCapabilitiesForPrincipal(sampleConfig, 'agent')
  assert.equal(caps.length, 2)
})

test('read invoke allowed without confirm', () => {
  const argsHash = hashArgs({})
  const policy = checkInvokePolicy(sampleConfig, {
    principal: 'agent',
    connectionId: 'demo',
    name: 'read_x',
    argsHash,
    confirmToken: null,
  })
  assert.equal(policy.ok, true)
})

test('write invoke requires confirm token', () => {
  const args = { body: { a: 1 } }
  const argsHash = hashArgs(args)
  const policy = checkInvokePolicy(sampleConfig, {
    principal: 'agent',
    connectionId: 'demo',
    name: 'write_x',
    argsHash,
    confirmToken: null,
  })
  assert.equal(policy.ok, false)
  assert.equal(policy.code, 428)
})

test('confirm token single use', () => {
  const argsHash = hashArgs({ body: { a: 1 } })
  const ctx = {
    principal: 'agent',
    connectionId: 'demo',
    name: 'write_x',
    argsHash,
  }
  const { confirmToken } = issueConfirmToken(ctx)
  assert.equal(consumeConfirmToken({ ...ctx, confirmToken }), true)
  assert.equal(consumeConfirmToken({ ...ctx, confirmToken }), false)
})

test('revoke principal grants', () => {
  const cfg = structuredClone(sampleConfig)
  const removed = revokePrincipalGrants(cfg, 'agent')
  assert.equal(removed, 1)
  assert.equal(cfg.grants.length, 0)
})

test('host:settings bypasses grant for read-only sepzok-speech', () => {
  const config = {
    connections: [{ ...SEPZOK_SPEECH_CONNECTION, enabled: true }],
    grants: [],
  }
  const route = config.connections[0].routes.find((r) => r.name === 'speech_synthesis')
  assert.equal(hostSettingsReadOnlyBypass('host:settings', 'sepzok-speech', route), true)
  assert.equal(hostSettingsReadOnlyBypass('app:demo', 'sepzok-speech', route), false)

  const policy = checkInvokePolicy(config, {
    principal: 'host:settings',
    connectionId: 'sepzok-speech',
    name: 'speech_synthesis',
    argsHash: hashArgs({ text: '你好' }),
    confirmToken: null,
    args: { text: '你好' },
  })
  assert.equal(policy.ok, true)
})

test('host:settings still denied without sepzok-speech connection', () => {
  const config = { connections: [], grants: [] }
  const policy = checkInvokePolicy(config, {
    principal: 'host:settings',
    connectionId: 'sepzok-speech',
    name: 'speech_synthesis',
    argsHash: hashArgs({ text: '你好' }),
    confirmToken: null,
  })
  assert.equal(policy.ok, false)
  assert.equal(policy.code, 404)
})

test('host:settings bypasses grant for read-only sepzok-llm', () => {
  const config = {
    connections: [{ ...SEPZOK_LLM_CONNECTION, enabled: true, provider: 'ondevice_llm' }],
    grants: [],
  }
  const route = config.connections[0].routes.find((r) => r.name === 'chat_completions')
  assert.equal(hostSettingsReadOnlyBypass('host:settings', 'sepzok-llm', route), true)

  const policy = checkInvokePolicy(config, {
    principal: 'host:settings',
    connectionId: 'sepzok-llm',
    name: 'chat_completions',
    argsHash: hashArgs({ body: { messages: [{ role: 'user', content: 'hi' }] } }),
    confirmToken: null,
    args: { body: { messages: [{ role: 'user', content: 'hi' }] } },
  })
  assert.equal(policy.ok, true)
})

test('host:settings bypasses grant for read-only sepzok-reply', () => {
  const slm = {
    ...SEPZOK_LLM_CONNECTION,
    id: 'sepzok-reply',
    provider: 'ondevice_llm',
    enabled: true,
    label: '本机短答',
  }
  const config = {
    connections: [slm],
    grants: [],
  }
  const route = slm.routes.find((r) => r.name === 'chat_completions')
  assert.equal(hostSettingsReadOnlyBypass('host:settings', 'sepzok-reply', route), true)
  assert.equal(hostSettingsReadOnlyBypass('app:demo', 'sepzok-reply', route), false)

  const policy = checkInvokePolicy(config, {
    principal: 'host:settings',
    connectionId: 'sepzok-reply',
    name: 'chat_completions',
    argsHash: hashArgs({ body: { messages: [{ role: 'user', content: 'hi' }] } }),
    confirmToken: null,
    args: { body: { messages: [{ role: 'user', content: 'hi' }] } },
  })
  assert.equal(policy.ok, true)
})

test('publicConnectionView keeps jsonMap', () => {
  const view = publicConnectionView({
    id: 'http-json',
    type: 'http',
    provider: 'http',
    enabled: true,
    label: 'HTTP JSON',
    baseUrl: 'https://api.example.com',
    routes: [
      {
        name: 'echo_json',
        method: 'POST',
        path: '/post',
        invokeStyle: 'json_map',
        jsonMap: { fields: { q: 'query' } },
      },
    ],
  })
  assert.deepEqual(view.routes[0].jsonMap, { fields: { q: 'query' } })
})
