import assert from 'node:assert/strict'
import { describe, it, beforeEach, afterEach } from 'node:test'
import { getRegisteredHostPlugin, resetHostPluginRuntimeForTests } from '../context.ts'
import { collectHostRuntimeInput } from '../input.ts'
import { computeDesiredHostPlugins } from '../reconcile.ts'
import { registerOfficialHostPlugins } from './registerOfficial.ts'
import { resetHostPluginPrefsForTests } from '../hostPluginPrefs.ts'
import { HOST_SPACES } from '../hostPlugins.ts'
import { resolveFiber, resolveWebSearch } from '../hostPluginState.ts'
import {
  gatewayHostPluginId,
  syncHostPluginInstances,
} from './hostPluginGateway.ts'

describe('hostPluginGateway hardened', () => {
  beforeEach(() => {
    resetHostPluginRuntimeForTests()
    resetHostPluginPrefsForTests()
    registerOfficialHostPlugins()
  })

  afterEach(() => {
    resetHostPluginRuntimeForTests()
    resetHostPluginPrefsForTests()
  })

  it('registers gateway plugin opt-in off and not desired until enabled', () => {
    syncHostPluginInstances([
      {
        id: 'demo-search',
        kind: 'web-search',
        layer: 'L1',
        provides: [HOST_SPACES.webSearch],
        requires: [],
        titleKey: 'a',
        summaryKey: 'b',
        permissions: ['web.search'],
        resolveState: 'resolveWebSearch',
      },
    ])
    const id = gatewayHostPluginId('demo-search')
    const input = collectHostRuntimeInput()
    assert.equal(computeDesiredHostPlugins(input).has(id), false)
    assert.equal(getRegisteredHostPlugin(id)?.resolveState, resolveWebSearch)
  })

  it('uses the manifest resolveState name instead of kind', () => {
    syncHostPluginInstances([
      {
        id: 'demo-search',
        kind: 'web-search',
        layer: 'L1',
        provides: [HOST_SPACES.webSearch],
        requires: [],
        titleKey: 'a',
        summaryKey: 'b',
        permissions: ['web.search'],
        resolveState: 'resolveFiber',
      },
    ])
    const plugin = getRegisteredHostPlugin(gatewayHostPluginId('demo-search'))
    assert.equal(plugin?.resolveState, resolveFiber)
    assert.throws(
      () =>
        syncHostPluginInstances([
          {
            id: 'demo-search-2',
            kind: 'home',
            layer: 'L1',
            provides: [HOST_SPACES.webSearch],
            requires: [],
            titleKey: 'a',
            summaryKey: 'b',
            permissions: ['web.search'],
            resolveState: 'resolveByKind',
          },
        ]),
      /unknown host plugin state resolver: resolveByKind/,
    )
  })
})
