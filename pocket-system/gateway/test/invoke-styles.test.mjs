import test from 'node:test'
import assert from 'node:assert/strict'
import { httpRequestContentType, prepareArgs } from '../lib/invoke.mjs'
import {
  checkInvokePolicy,
  deleteConnection,
  listCapabilitiesForPrincipal,
  upsertConnection,
  upsertGrant,
} from '../lib/policy.mjs'
import { hashArgs } from '../lib/config.mjs'
import {
  DEMO_HTTP_CONNECTION,
  SEPZOK_LLM_CONNECTION,
} from '../lib/defaults.mjs'
import { install as installAnthropicGateway } from '../../plugins/ai-protocol-anthropic/gateway/install.mjs'

test('sepzok-speech uses octet-stream to avoid CloudBase 100KB JSON cap', () => {
  assert.equal(
    httpRequestContentType({ id: 'sepzok-speech', provider: 'zaoget_speech' }),
    'application/octet-stream',
  )
  assert.equal(
    httpRequestContentType({ id: 'sepzok-web', provider: 'pocket_web' }),
    'application/json',
  )
})

test('json_body lifts top-level query when body missing', () => {
  const conn = { id: 'sepzok-web', baseUrl: 'https://api.example/v1' }
  const route = { name: 'web_search', invokeStyle: 'json_body' }
  const lifted = prepareArgs(conn, route, { query: 'hello', count: 5 })
  assert.deepEqual(lifted.body, { query: 'hello', count: 5 })
  const nested = prepareArgs(conn, route, {
    body: { query: 'nested' },
    pathParams: { x: 1 },
  })
  assert.deepEqual(nested.body, { query: 'nested' })
  assert.deepEqual(nested.pathParams, { x: 1 })
  assert.throws(
    () => prepareArgs(conn, route, { baseUrl: 'https://evil.example', query: 'x' }),
    /baseUrl/,
  )
})

test('openai_chat fills defaultModel and rejects baseUrl override', () => {
  const conn = { ...SEPZOK_LLM_CONNECTION, defaultModel: 'deepseek-v4-flash' }
  const route = conn.routes[0]
  const prepared = prepareArgs(conn, route, {
    body: { messages: [{ role: 'user', content: 'hi' }] },
  })
  assert.equal(prepared.body.model, 'deepseek-v4-flash')
  assert.equal(prepared.body.messages.length, 1)
  assert.throws(
    () =>
      prepareArgs(conn, route, {
        baseUrl: 'https://evil.example',
        body: { messages: [{ role: 'user', content: 'hi' }] },
      }),
    /baseUrl/,
  )
})

test('openai_chat requires messages array', () => {
  const conn = SEPZOK_LLM_CONNECTION
  assert.throws(
    () => prepareArgs(conn, conn.routes[0], { body: {} }),
    /messages/,
  )
})

test('anthropic_messages refuses until the protocol plugin installs', () => {
  assert.throws(
    () =>
      prepareArgs(
        { defaultModel: 'claude-sonnet-5-5', provider: 'anthropic' },
        { invokeStyle: 'anthropic_messages' },
        { body: { messages: [{ role: 'user', content: 'hi' }] } },
      ),
    /Anthropic 线协议未接入/,
  )
})

test('anthropic_messages converts OpenAI body to Anthropic wire', () => {
  installAnthropicGateway()
  const conn = {
    id: 'sepzok-llm',
    defaultModel: 'claude-sonnet-5-5',
    provider: 'anthropic',
  }
  const route = {
    name: 'chat_completions',
    invokeStyle: 'anthropic_messages',
    path: '/v1/messages',
  }
  const prepared = prepareArgs(conn, route, {
    body: {
      messages: [
        { role: 'system', content: 'sys' },
        { role: 'user', content: 'hi' },
      ],
      stream: true,
    },
  })
  assert.equal(prepared.body.model, 'claude-sonnet-5-5')
  assert.equal(prepared.body.system, 'sys')
  assert.equal(prepared.body.stream, undefined)
  assert.deepEqual(prepared.body.messages, [{ role: 'user', content: 'hi' }])
  assert.ok(prepared.body.max_tokens >= 1)
})

test('multi connection grant isolation', () => {
  const config = {
    connections: [
      {
        ...DEMO_HTTP_CONNECTION,
        id: 'http-a',
        enabled: true,
        baseUrl: 'https://a.example',
      },
      {
        ...DEMO_HTTP_CONNECTION,
        id: 'http-b',
        enabled: true,
        baseUrl: 'https://b.example',
      },
    ],
    grants: [],
  }
  upsertGrant(config, {
    principal: 'app:demo',
    connectionId: 'http-a',
    capabilities: ['get_ip'],
    enabled: true,
  })

  const caps = listCapabilitiesForPrincipal(config, 'app:demo')
  assert.equal(caps.length, 1)
  assert.equal(caps[0].connectionId, 'http-a')

  const denied = checkInvokePolicy(config, {
    principal: 'app:demo',
    connectionId: 'http-b',
    name: 'get_ip',
    argsHash: hashArgs({}),
    confirmToken: null,
    args: {},
  })
  assert.equal(denied.ok, false)
  assert.equal(denied.code, 403)

  const allowed = checkInvokePolicy(config, {
    principal: 'app:demo',
    connectionId: 'http-a',
    name: 'get_ip',
    argsHash: hashArgs({}),
    confirmToken: null,
    args: {},
  })
  assert.equal(allowed.ok, true)
})

test('upsertConnection and deleteConnection cleans grants', () => {
  const config = { connections: [], grants: [] }
  upsertConnection(config, {
    id: 'http-staging',
    provider: 'http',
    baseUrl: 'https://staging.example',
    routes: DEMO_HTTP_CONNECTION.routes,
  })
  upsertGrant(config, {
    principal: 'app:x',
    connectionId: 'http-staging',
    capabilities: ['get_ip'],
    enabled: true,
  })
  upsertGrant(config, {
    principal: 'app:x',
    connectionId: 'other',
    capabilities: ['get_ip'],
    enabled: true,
  })
  const result = deleteConnection(config, 'http-staging')
  assert.equal(result.removedConnections, 1)
  assert.equal(result.removedGrants, 1)
  assert.equal(config.connections.length, 0)
  assert.equal(config.grants.length, 1)
  assert.equal(config.grants[0].connectionId, 'other')
})
