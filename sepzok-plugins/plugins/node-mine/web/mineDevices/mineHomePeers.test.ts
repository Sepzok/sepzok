import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import {
  MINE_DEVICES_KEY,
  ensureLocalMineDevice,
  joinMineDevice,
  listMineHomePeerDevices,
  mineHomePeerOrigin,
} from './index.ts'
import '../../../../src/lib/replicaBridge.install.test.ts'

const mem = new Map<string, string>()

beforeEach(() => {
  mem.clear()
  const g = globalThis as unknown as {
    localStorage: {
      getItem: (k: string) => string | null
      setItem: (k: string, v: string) => void
      removeItem: (k: string) => void
    }
  }
  g.localStorage = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => {
      mem.set(k, v)
    },
    removeItem: (k) => {
      mem.delete(k)
    },
  }
  void MINE_DEVICES_KEY
})

describe('listMineHomePeerDevices', () => {
  it('lists other mine-circle devices that have an origin', () => {
    ensureLocalMineDevice('手机')
    joinMineDevice({
      deviceId: 'desk_1',
      name: '桌上随造',
      origin: 'http://192.168.1.8:8791/',
    })
    joinMineDevice({
      deviceId: 'no_origin',
      name: '无地址',
    })
    const peers = listMineHomePeerDevices()
    assert.equal(peers.length, 1)
    assert.equal(peers[0]?.deviceId, 'desk_1')
    assert.equal(mineHomePeerOrigin(peers[0]!), 'http://192.168.1.8:8791')
  })

  it('excludes retired cloud-cap nodes from home swipe peers', async () => {
    const {
      upsertCloudCapMineDevice,
      isCloudCapMineDevice,
      syncCloudCapMineDevices,
    } = await import('./mineHomePeers.ts')
    ensureLocalMineDevice('手机')
    joinMineDevice({
      deviceId: 'desk_1',
      name: '桌上随造',
      origin: 'http://192.168.1.8:8791/',
    })
    upsertCloudCapMineDevice({
      providerId: 'sepzok-official',
      name: '官方云',
    })
    const peers = listMineHomePeerDevices()
    assert.equal(peers.length, 1)
    assert.equal(peers[0]?.deviceId, 'desk_1')
    assert.equal(
      peers.some((d) => d.providerId === 'sepzok-official'),
      false,
    )
    syncCloudCapMineDevices([])
    assert.equal(
      listMineHomePeerDevices().some((d) => d.providerId === 'sepzok-official'),
      false,
    )
    // Helper still classifies store rows if present before purge.
    upsertCloudCapMineDevice({
      providerId: 'sepzok-official',
      name: '官方云',
    })
    const { listMineCircleDevices } = await import('./store.ts')
    const cloud = listMineCircleDevices().find(
      (d) => d.providerId === 'sepzok-official',
    )
    assert.ok(cloud)
    assert.equal(isCloudCapMineDevice(cloud!), true)
    assert.equal(mineHomePeerOrigin(cloud!), 'cloud:sepzok-official')
  })
})
