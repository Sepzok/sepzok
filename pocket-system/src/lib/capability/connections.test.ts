import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import type { GatewayConnectionInfo } from '../gateway/types.ts'
import {
  getRegisteredHostPlugin,
  isHostPluginApplied,
  isHostSpaceActive,
  resetHostPluginRuntimeForTests,
} from './context.ts'
import { HOST_SPACES } from './hostPlugins.ts'
import { lastHostConnections, rememberHostConnections } from './input.ts'
import {
  adoptHostConnections,
  shouldAdoptConnectionSnapshot,
  syncConnectionPluginInstances,
} from './plugins/connections.ts'

function httpConnection(id: string): GatewayConnectionInfo {
  return {
    id,
    type: 'http',
    provider: 'http',
    enabled: true,
    label: id,
    routes: [],
  }
}

afterEach(() => {
  rememberHostConnections([])
  resetHostPluginRuntimeForTests()
})

describe('shouldAdoptConnectionSnapshot', () => {
  it('adopts only after a paired fetch completes', () => {
    assert.equal(
      shouldAdoptConnectionSnapshot({ paired: false, fetched: false }),
      false,
    )
    assert.equal(
      shouldAdoptConnectionSnapshot({ paired: true, fetched: false }),
      false,
    )
    assert.equal(
      shouldAdoptConnectionSnapshot({ paired: true, fetched: true }),
      true,
    )
  })
})

describe('adoptHostConnections', () => {
  it('keeps live HTTP instances during the pair transition before fetch', () => {
    adoptHostConnections([httpConnection('custom-http-1')])
    assert.ok(getRegisteredHostPlugin('conn-http:custom-http-1'))
    assert.equal(isHostPluginApplied('conn-http:custom-http-1'), true)
    assert.equal(isHostSpaceActive(HOST_SPACES.http), true)

    assert.equal(
      shouldAdoptConnectionSnapshot({ paired: true, fetched: false }),
      false,
    )
    assert.ok(getRegisteredHostPlugin('conn-http:custom-http-1'))
    assert.equal(lastHostConnections()[0]?.id, 'custom-http-1')
  })

  it('clears instances when an authoritative empty paired fetch arrives', () => {
    adoptHostConnections([httpConnection('custom-http-1')])
    assert.equal(
      shouldAdoptConnectionSnapshot({ paired: true, fetched: true }),
      true,
    )
    adoptHostConnections([])
    assert.equal(getRegisteredHostPlugin('conn-http:custom-http-1'), undefined)
    assert.equal(isHostSpaceActive(HOST_SPACES.http), false)
    assert.deepEqual(lastHostConnections(), [])
  })

  it('syncs only user HTTP/MCP rows as instance plugins', () => {
    syncConnectionPluginInstances([
      httpConnection('custom-http-1'),
      {
        id: 'sepzok-llm',
        type: 'http',
        provider: 'openai_compat',
        enabled: true,
        label: 'LLM',
        routes: [],
      },
    ])
    assert.ok(getRegisteredHostPlugin('conn-http:custom-http-1'))
    assert.equal(getRegisteredHostPlugin('conn-http:sepzok-llm'), undefined)
  })
})
