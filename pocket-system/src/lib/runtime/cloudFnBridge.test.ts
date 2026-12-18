import { resolveFiber } from '../capability/hostPluginState.ts'
import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  applyHostPlugin,
  registerHostPlugin,
  resetHostPluginRuntimeForTests,
} from '../capability/context.ts'
import { HOST_SPACES } from '../capability/hostPlugins.ts'
import { handleCloudFnBridgeRequest } from './cloudFnBridge.ts'

type Calls = {
  list: Array<{ appId?: string; backendId?: string } | undefined>
  publish: Array<{ appId?: string }>
  backends: number
}

function installFake(calls: Calls): void {
  registerHostPlugin({
    resolveState: resolveFiber,
    id: 'test-cloud-fn-host',
    kind: 'cloud-api',
    space: HOST_SPACES.cloudApi,
    provides: [HOST_SPACES.cloudApi],
    requires: [],
    layer: 'L1',
    titleKey: 'test.cloudFn.title',
    summaryKey: 'test.cloudFn.summary',
    apply(ctx) {
      ctx.provide(HOST_SPACES.cloudApi, {
        invokeFn: async () => ({ ok: true }),
        listBackends: () => {
          calls.backends += 1
          return []
        },
        listFns: async (opts?: { appId?: string; backendId?: string }) => {
          calls.list.push(opts)
          return []
        },
        publishFn: async (spec: { appId?: string }) => {
          calls.publish.push(spec)
          return { id: 'fn' }
        },
      })
    },
  })
  applyHostPlugin('test-cloud-fn-host')
}

describe('cloudFnBridge host app id', () => {
  afterEach(() => {
    resetHostPluginRuntimeForTests()
  })

  it('rejects a self-reported appId that is not the host app', async () => {
    const calls: Calls = { list: [], publish: [], backends: 0 }
    installFake(calls)
    await assert.rejects(
      () =>
        handleCloudFnBridgeRequest(
          {
            source: 'sepzok-cloud-fn',
            type: 'request',
            id: 1,
            method: 'publish',
            params: { appId: 'other-app', backendId: 'backend', name: 'fn' },
          },
          'host-app',
        ),
      /不一致/,
    )
    assert.equal(calls.publish.length, 0)
    await assert.rejects(
      () =>
        handleCloudFnBridgeRequest(
          {
            source: 'sepzok-cloud-fn',
            type: 'request',
            id: 2,
            method: 'listBackends',
            params: { appId: 'other-app' },
          },
          'host-app',
        ),
      /不一致/,
    )
    assert.equal(calls.backends, 0)
  })

  it('uses the host app id when the request omits or repeats it', async () => {
    const calls: Calls = { list: [], publish: [], backends: 0 }
    installFake(calls)
    await handleCloudFnBridgeRequest(
      {
        source: 'sepzok-cloud-fn',
        type: 'request',
        id: 3,
        method: 'listFns',
        params: {},
      },
      'host-app',
    )
    await handleCloudFnBridgeRequest(
      {
        source: 'sepzok-cloud-fn',
        type: 'request',
        id: 4,
        method: 'publish',
        params: { backendId: 'backend', name: 'fn', appId: 'host-app' },
      },
      'host-app',
    )
    assert.equal(calls.list[0]?.appId, 'host-app')
    assert.equal(calls.publish[0]?.appId, 'host-app')
  })

  it('rejects an empty host app id before calling the cloud api', async () => {
    const calls: Calls = { list: [], publish: [], backends: 0 }
    installFake(calls)
    await assert.rejects(
      () =>
        handleCloudFnBridgeRequest(
          {
            source: 'sepzok-cloud-fn',
            type: 'request',
            id: 5,
            method: 'listBackends',
          },
          '  ',
        ),
      /需要 appId/,
    )
    assert.equal(calls.backends, 0)
  })
})
