import { readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import type { PocketApp } from '../../types.ts'
import { installChannelSlot } from '../capability/query.ts'
import { grantAppRequestedCapabilities } from './grantAppRequested.ts'
import type { GatewayConnectionInfo, GatewayGrant } from './types.ts'
import {
  hasLightAppGrant,
  resetLightAppGrantsForTests,
} from '../capability/lightAppGrants.ts'

const here = dirname(fileURLToPath(import.meta.url))

function app(partial: Partial<PocketApp> & Pick<PocketApp, 'id' | 'name'>): PocketApp {
  return {
    description: '',
    files: {},
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  }
}

describe('grantAppRequestedCapabilities', () => {
  it('upserts sepzok-reply after a successful host sync', async () => {
    const grants: GatewayGrant[] = []
    await grantAppRequestedCapabilities(
      app({
        id: 'slm-demo',
        name: '本机短答',
        requestedCapabilities: [
          {
            connectionId: 'sepzok-reply',
            capabilities: ['chat_completions'],
          },
        ],
      }),
      {
        isPaired: () => true,
        syncRequestedHostConnections: async () => ({
          slm: { status: 'ok', message: 'ok' },
        }),
        fetchGatewayConfig: async () => ({
          connections: [
            {
              id: 'sepzok-reply',
              type: 'http',
              provider: 'ondevice_llm',
              enabled: true,
              label: '本机短答',
              routes: [],
            } satisfies GatewayConnectionInfo,
          ],
          grants: [],
        }),
        upsertGatewayGrant: async (grant) => {
          grants.push(grant)
        },
      },
    )
    assert.deepEqual(grants, [
      {
        principal: 'app:slm-demo',
        connectionId: 'sepzok-reply',
        capabilities: ['chat_completions'],
        enabled: true,
      },
    ])
  })

  it('skips host-local requests and does not upsert', async () => {
    let syncCalls = 0
    let upserts = 0
    await grantAppRequestedCapabilities(
      app({
        id: 'local-only',
        name: '剪贴板',
        requestedCapabilities: [
          { connectionId: 'sepzok-media', capabilities: ['media_pick'] },
        ],
      }),
      {
        syncRequestedHostConnections: async () => {
          syncCalls += 1
          return {}
        },
        fetchGatewayConfig: async () => ({ connections: [], grants: [] }),
        upsertGatewayGrant: async () => {
          upserts += 1
        },
      },
    )
    assert.equal(syncCalls, 0)
    assert.equal(upserts, 0)
  })

  it('grants pkg:/light: locally without a gateway connection', async () => {
    resetLightAppGrantsForTests()
    let syncCalls = 0
    let upserts = 0
    await grantAppRequestedCapabilities(
      app({
        id: 'caller',
        name: '调用方',
        requestedCapabilities: [
          {
            connectionId: 'pkg:notes',
            capabilities: ['write'],
            description: '随手记 · 记一笔',
          },
        ],
      }),
      {
        syncRequestedHostConnections: async () => {
          syncCalls += 1
          return {}
        },
        fetchGatewayConfig: async () => ({ connections: [], grants: [] }),
        upsertGatewayGrant: async () => {
          upserts += 1
        },
      },
    )
    assert.equal(syncCalls, 0)
    assert.equal(upserts, 0)
    assert.equal(hasLightAppGrant('app:caller', 'pkg:notes', 'write'), true)
    resetLightAppGrantsForTests()
  })

  it('upserts light grants on unpaired web and skips speech', async () => {
    resetLightAppGrantsForTests()
    let syncCalls = 0
    let upserts = 0
    await grantAppRequestedCapabilities(
      app({
        id: '59410aea-4f34-488e-bee2-2e748fb4eb2c',
        name: '单位换算便签',
        requestedCapabilities: [
          {
            connectionId: 'light:4de55814-330a-4a20-ace9-899b9368922e',
            capabilities: ['add-todo'],
          },
          {
            connectionId: 'sepzok-speech',
            capabilities: ['speech_recognize'],
          },
        ],
      }),
      {
        isPaired: () => false,
        syncRequestedHostConnections: async () => {
          syncCalls += 1
          return {}
        },
        fetchGatewayConfig: async () => {
          throw new Error('gateway must not run unpaired')
        },
        upsertGatewayGrant: async () => {
          upserts += 1
        },
      },
    )
    assert.equal(syncCalls, 0)
    assert.equal(upserts, 0)
    assert.equal(
      hasLightAppGrant(
        'app:59410aea-4f34-488e-bee2-2e748fb4eb2c',
        'light:4de55814-330a-4a20-ace9-899b9368922e',
        'add-todo',
      ),
      true,
    )
    resetLightAppGrantsForTests()
  })

  it('aborts when slm sync misses and no connection is grantable', async () => {
    await assert.rejects(
      () =>
        grantAppRequestedCapabilities(
          app({
            id: 'slm-miss',
            name: '本机短答',
            requestedCapabilities: [
              {
                connectionId: 'sepzok-reply',
                capabilities: ['chat_completions'],
              },
            ],
          }),
          {
            isPaired: () => true,
            syncRequestedHostConnections: async () => ({
              slm: { status: 'skipped', reason: 'slm_not_ready' },
            }),
            fetchGatewayConfig: async () => ({ connections: [], grants: [] }),
            upsertGatewayGrant: async () => {
              throw new Error('must not upsert')
            },
          },
        ),
      /本机短答|on-device|slm|未/i,
    )
  })

  it('CapabilityGrantPrompt uses the shared grant path', () => {
    const src = readFileSync(
      join(here, '../../components/CapabilityGrantPrompt.tsx'),
      'utf8',
    )
    assert.match(src, /grantAppRequestedCapabilities/)
    assert.doesNotMatch(src, /upsertGatewayGrant/)
    assert.match(src, /playerGrantableRequests/)
    assert.match(src, /showSettings/)
    assert.match(src, /isLightAppGrantSet/)
    assert.match(src, /capability-grant-list/)
    assert.match(src, /prompts.capabilityGrant.invoke.title/)
    assert.doesNotMatch(src, /style=\{\{\s*margin: 0/)
    assert.match(src, /grantableNow/)
    assert.doesNotMatch(src, /const needsPair = gatewayNeeded/)
    const run = readFileSync(join(here, '../../views/RunView.tsx'), 'utf8')
    assert.match(run, /grantableNow/)
    assert.doesNotMatch(run, /grantableCapabilityRequests/)
    assert.doesNotMatch(
      run,
      /if \(!requests\.length \|\| !isGatewayPaired\(\)\)/,
    )
    const studio = readStudioViewSource()
    assert.match(studio, /grantableNow|grantableCapabilityRequests/)
    const invokeFlow = readFileSync(
      join(here, '../../../e2e/guided-docs/flows/demo-action-invoke/index.js'),
      'utf8',
    )
    assert.doesNotMatch(invokeFlow, /grantRequested/)
  })

  it('player grant path only auto-grants local requests', () => {
    const src = readFileSync(join(here, 'grantAppRequested.ts'), 'utf8')
    assert.match(src, /playerAutoGrantRequests/)
    assert.match(src, /capabilityOn\('player\.boot'\)/)
    assert.doesNotMatch(src, /isPlayerCloudBuild/)
    assert.match(src, /if \(!paired\) return/)
    assert.match(src, /upsertHostGrant/)
    assert.match(src, /capabilityLane/)
    assert.doesNotMatch(src, /isLightAppCapabilityRequest/)
    assert.doesNotMatch(src, /await io\.upsertGatewayGrant/)
  })

  it('player.boot drops cloud requests and still syncs a local pack connection', async () => {
    installChannelSlot({ capabilities: { 'player.boot': 'on' } })
    let cloudSyncs = 0
    await grantAppRequestedCapabilities(
      app({
        id: 'pack-cloud',
        name: '模板',
        requestedCapabilities: [
          { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
        ],
      }),
      {
        isPaired: () => true,
        syncRequestedHostConnections: async () => {
          cloudSyncs += 1
          return {}
        },
        fetchGatewayConfig: async () => {
          throw new Error('must not fetch')
        },
        upsertGatewayGrant: async () => {
          throw new Error('must not upsert')
        },
      },
    )
    assert.equal(cloudSyncs, 0)

    let localSyncs = 0
    await grantAppRequestedCapabilities(
      app({
        id: 'pack-local',
        name: '模板',
        requestedCapabilities: [
          { connectionId: 'sepzap-share', capabilities: ['share_send'] },
        ],
      }),
      {
        isPaired: () => true,
        syncRequestedHostConnections: async () => {
          localSyncs += 1
          return {}
        },
        fetchGatewayConfig: async () => ({
          connections: [
            {
              id: 'sepzap-share',
              type: 'http',
              provider: 'share',
              enabled: true,
              label: '分享',
              routes: [],
            },
          ],
          grants: [],
        }),
        upsertGatewayGrant: async () => {},
      },
    )
    installChannelSlot(null)
    assert.equal(localSyncs, 1)
  })

  it('keeps cloud requests when player.boot is off', async () => {
    let syncs = 0
    await grantAppRequestedCapabilities(
      app({
        id: 'oss-player-flag',
        name: '开源',
        requestedCapabilities: [
          { connectionId: 'sepzok-reply', capabilities: ['chat_completions'] },
        ],
      }),
      {
        isPaired: () => true,
        syncRequestedHostConnections: async () => {
          syncs += 1
          return { slm: { status: 'ok', message: 'ok' } }
        },
        fetchGatewayConfig: async () => ({
          connections: [
            {
              id: 'sepzok-reply',
              type: 'http',
              provider: 'ondevice_llm',
              enabled: true,
              label: '本机短答',
              routes: [],
            },
          ],
          grants: [],
        }),
        upsertGatewayGrant: async () => {},
      },
    )
    assert.equal(syncs, 1)
  })
})
