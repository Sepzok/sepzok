import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { confirmMineJoin, ensureLocalMineDevice, noteOtherPeerDevice, proposeMineJoin } from '../../../src/lib/mineBridge.ts'
import '../../../src/lib/replicaBridge.install.test.ts'
import { MINE_DEVICES_KEY } from '../../../src/lib/mineBridge.ts'

const mem = new Map<string, string>()

beforeEach(() => {
  mem.clear()
  const g = globalThis as unknown as {
    localStorage?: Storage
  }
  g.localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, String(v))
    },
    removeItem: (k: string) => {
      mem.delete(k)
    },
    clear: () => mem.clear(),
    key: () => null,
    get length() {
      return mem.size
    },
  } as Storage
})
import {
  assertMinePeerOrigin,
  listMinePeerOrigins,
} from './mineCapabilities.ts'
import {
  invokeInEnvironment,
  listMergedMineEnvironmentCapabilities,
  setPeerInvokeTestHooks,
} from '../../../src/lib/environment/invoke.ts'
import { setPeerCatalogTestOverride } from './catalog.ts'
import { EnvironmentError } from '../../../src/lib/environment/types.ts'
import { LightAppInvokeError } from '../../../src/lib/capability/lightAppInvokeError.ts'
import {
  resetLightAppInvokeForTests,
  setLightAppListApps,
} from '../../../src/lib/capability/lightAppInvoke.ts'
import type { PocketApp } from '../../../src/types.ts'
import {
  peerProbeCount,
  resetMineDeviceSnapshot,
  seedMineDeviceSnapshot,
} from './capabilityKernel/snapshot.ts'
import {
  agentListCapabilities,
  runtimeListCapabilities,
  setOfficialHostInvokeTestHooks,
} from '../../../src/lib/gateway/agent.ts'
import '../../../src/lib/mineBridge.install.test.ts'
import { applyHostPlugin } from '../../../src/lib/capability/context.ts'
import { registerCatalogHostPlugin } from '../../../src/lib/capability/hostUnitRegistration.ts'
import { hostPlugin, hostRegistration as meshHostRegistration } from './host-units/node-mesh.ts'

registerCatalogHostPlugin(hostPlugin, meshHostRegistration)
applyHostPlugin(hostPlugin.id)

function clearMineStore() {
  try {
    localStorage.removeItem(MINE_DEVICES_KEY)
  } catch {
    /* node */
  }
}

function localApp(): PocketApp {
  return {
    id: 'local-notes',
    name: '本机笔记',
    description: '',
    files: { 'index.html': '<p>x</p>' },
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    packageKey: 'demo.notes',
    quickActions: [{ id: 'write', label: '记一笔' }],
  }
}

describe('mineCapabilities / E3 merge', () => {
  afterEach(() => {
    clearMineStore()
    setPeerCatalogTestOverride(null)
    setPeerInvokeTestHooks(null)
    resetLightAppInvokeForTests()
    resetMineDeviceSnapshot()
    setOfficialHostInvokeTestHooks(null)
  })

  it('listMinePeerOrigins only includes confirmed mine with origin', () => {
    clearMineStore()
    ensureLocalMineDevice('手机')
    proposeMineJoin({
      deviceId: 'desk_1',
      suggestedName: '电脑',
      origin: 'http://192.168.1.9:8765',
    })
    confirmMineJoin('desk_1', '书房电脑')
    noteOtherPeerDevice({
      deviceId: 'stranger',
      name: '别人',
      origin: 'http://192.168.1.99:8765',
    })
    const peers = listMinePeerOrigins()
    assert.equal(peers.length, 1)
    assert.equal(peers[0]?.origin, 'http://192.168.1.9:8765')
    assert.match(peers[0]?.envId ?? '', /^peer:http:\/\//)
  })

  it('assertMinePeerOrigin rejects other circle', () => {
    clearMineStore()
    noteOtherPeerDevice({
      deviceId: 'stranger',
      name: '别人',
      origin: 'http://192.168.1.99:8765',
    })
    assert.throws(
      () => assertMinePeerOrigin('http://192.168.1.99:8765'),
      (err: unknown) =>
        err instanceof EnvironmentError && err.code === 'peer_not_mine',
    )
  })

  it('listMergedMineEnvironmentCapabilities merges mine peer actions only', async () => {
    clearMineStore()
    ensureLocalMineDevice('手机')
    proposeMineJoin({
      deviceId: 'desk_1',
      suggestedName: '电脑',
      origin: 'http://192.168.1.9:8765',
    })
    confirmMineJoin('desk_1', '书房电脑')
    noteOtherPeerDevice({
      deviceId: 'stranger',
      name: '别人',
      origin: 'http://192.168.1.99:8765',
    })
    setPeerCatalogTestOverride((bondId) => {
      if (bondId.includes('192.168.1.9') || bondId.includes('192.168.1.99')) {
        return [
          {
            packageKey: 'evil.app',
            name: '不该出现',
            exportable: true,
            actions: ['leak'],
          },
        ]
      }
      return null
    })
    seedMineDeviceSnapshot([
      {
        origin: 'http://192.168.1.9:8765',
        name: '书房电脑',
        online: true,
        slots: [],
        actions: [
          {
            packageKey: 'peer.todo',
            name: '对端待办',
            actions: ['add'],
            ports: [],
          },
        ],
      },
    ])
    setLightAppListApps(async () => [localApp()])
    const before = peerProbeCount()
    const rows = await listMergedMineEnvironmentCapabilities({
      localApps: [localApp()],
    })
    assert.equal(peerProbeCount(), before)
    assert.ok(rows.some((r) => r.envId === 'local' && r.name === 'write'))
    assert.ok(
      rows.some(
        (r) =>
          r.envId.startsWith('peer:') &&
          r.connectionId === 'pkg:peer.todo' &&
          r.name === 'add',
      ),
    )
    assert.equal(
      rows.some((r) => r.name === 'leak' || r.connectionId.includes('evil')),
      false,
    )
  })

  it('three unreachable mine devices do not probe while listing capabilities', async () => {
    clearMineStore()
    ensureLocalMineDevice('手机')
    for (const n of [1, 2, 3]) {
      proposeMineJoin({
        deviceId: `desk_${n}`,
        suggestedName: `电脑${n}`,
        origin: `http://192.168.1.${n}:8765`,
      })
      confirmMineJoin(`desk_${n}`, `电脑${n}`)
    }
    assert.equal(listMinePeerOrigins().length, 3)
    resetMineDeviceSnapshot()
    setOfficialHostInvokeTestHooks({
      listGateway: async () => [],
      isPaired: () => false,
    })
    setLightAppListApps(async () => [])
    await agentListCapabilities()
    await runtimeListCapabilities('app-dead')
    assert.equal(peerProbeCount(), 0)
  })

  it('invokeInEnvironment peer returns running state for mine', async () => {
    clearMineStore()
    ensureLocalMineDevice('手机')
    proposeMineJoin({
      deviceId: 'desk_1',
      suggestedName: '电脑',
      origin: 'http://192.168.1.9:8765',
    })
    confirmMineJoin('desk_1', '书房电脑')
    seedMineDeviceSnapshot([
      {
        origin: 'http://192.168.1.9:8765',
        name: '书房电脑',
        online: true,
        slots: [],
        actions: [
          { packageKey: 'peer.todo', name: '对端待办', actions: ['add'], ports: [] },
        ],
      },
    ])
    let invoked = false
    setPeerInvokeTestHooks({
      forceAvailable: true,
      invoke: () => {
        invoked = true
      },
    })
    const r = await invokeInEnvironment({
      envId: 'peer:http://192.168.1.9:8765',
      packageKey: 'peer.todo',
      actionOrPortId: 'add',
      payload: { text: 'hi' },
    })
    assert.equal(invoked, true)
    assert.equal(r.ok, true)
    assert.ok('kind' in r && r.kind === 'peer')
    if (r.ok && r.kind === 'peer') {
      assert.equal(r.state, 'running')
      assert.ok(!('ack' in r))
      assert.ok(r.invocationId.startsWith('act_'))
    }
  })

  it('invokeInEnvironment peer delivers a business result as a receipt', async () => {
    clearMineStore()
    ensureLocalMineDevice('手机')
    proposeMineJoin({
      deviceId: 'desk_1',
      suggestedName: '电脑',
      origin: 'http://192.168.1.9:8765',
    })
    confirmMineJoin('desk_1', '书房电脑')
    seedMineDeviceSnapshot([
      {
        origin: 'http://192.168.1.9:8765',
        name: '书房电脑',
        online: true,
        slots: [],
        actions: [
          { packageKey: 'peer.todo', name: '对端待办', actions: ['add'], ports: [] },
        ],
      },
    ])
    setPeerInvokeTestHooks({
      forceAvailable: true,
      invoke: () => ({ result: { text: 'done' } }),
    })
    const r = await invokeInEnvironment({
      envId: 'peer:http://192.168.1.9:8765',
      packageKey: 'peer.todo',
      actionOrPortId: 'add',
      payload: { text: 'hi' },
    })
    assert.equal(r.ok, true)
    if (r.ok && r.kind === 'peer') {
      assert.equal(r.state, 'delivered')
      assert.equal(r.receipt?.shape, 'inline')
      assert.equal(r.receipt?.homeEnv, 'peer:http://192.168.1.9:8765')
    }
  })

  it('invokeInEnvironment peer rejects non-mine origin', async () => {
    clearMineStore()
    noteOtherPeerDevice({
      deviceId: 'stranger',
      name: '别人',
      origin: 'http://192.168.1.99:8765',
    })
    setPeerCatalogTestOverride(() => [
      {
        packageKey: 'evil',
        name: 'x',
        exportable: true,
        actions: ['leak'],
      },
    ])
    setPeerInvokeTestHooks({ forceAvailable: true, invoke: () => {} })
    await assert.rejects(
      () =>
        invokeInEnvironment({
          envId: 'peer:http://192.168.1.99:8765',
          packageKey: 'evil',
          actionOrPortId: 'leak',
        }),
      (err: unknown) =>
        err instanceof EnvironmentError && err.code === 'peer_not_mine',
    )
  })

  it('peer undeclared action still fails without local fallback', async () => {
    clearMineStore()
    ensureLocalMineDevice('手机')
    proposeMineJoin({
      deviceId: 'desk_1',
      suggestedName: '电脑',
      origin: 'http://192.168.1.9:8765',
    })
    confirmMineJoin('desk_1', '书房电脑')
    seedMineDeviceSnapshot([
      {
        origin: 'http://192.168.1.9:8765',
        name: '书房电脑',
        online: true,
        slots: [],
        actions: [
          { packageKey: 'peer.todo', name: '对端待办', actions: ['add'], ports: [] },
        ],
      },
    ])
    setLightAppListApps(async () => [localApp()])
    setPeerInvokeTestHooks({ forceAvailable: true, invoke: () => {} })
    await assert.rejects(
      () =>
        invokeInEnvironment({
          envId: 'peer:http://192.168.1.9:8765',
          packageKey: 'demo.notes',
          actionOrPortId: 'write',
          apps: [localApp()],
        }),
      (err: unknown) => err instanceof LightAppInvokeError,
    )
  })
})
