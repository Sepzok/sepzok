import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import {
  buildHomeDeviceMenuRows,
  listOtherDeviceRows,
  markOfflineDeviceRows,
} from '../web/home/homeDeviceRows.ts'
import { MINE_DEVICES_KEY, ensureLocalMineDevice, joinMineDevice, upsertCloudCapMineDevice, listMineHomePeerDevices } from '../../../src/lib/mineBridge.ts'
import '../../../src/lib/mineBridge.install.test.ts'
import '../../../src/lib/replicaBridge.install.test.ts'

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

describe('homeDeviceRows', () => {
  it('builds local + mine + other; mine origin excluded from other', () => {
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
    assert.ok(peers.some((d) => d.deviceId === 'desk_1'))
    assert.equal(
      peers.some((d) => d.providerId === 'sepzok-official'),
      false,
    )

    const rows = buildHomeDeviceMenuRows({
      localName: '本机',
      pairedOthers: [
        { origin: 'http://192.168.1.8:8791', label: '桌上随造' },
        { origin: 'http://10.0.0.2:8791', label: '别人的手机' },
      ],
    })
    assert.equal(rows[0]?.kind, 'local')
    assert.ok(rows.some((r) => r.kind === 'mine' && r.deviceId === 'desk_1'))
    assert.equal(
      rows.some(
        (r) => r.kind === 'mine' && r.providerId === 'sepzok-official',
      ),
      false,
    )
    const others = listOtherDeviceRows([
      { origin: 'http://192.168.1.8:8791', label: '桌上随造' },
      { origin: 'http://10.0.0.2:8791', label: '别人的手机' },
    ])
    assert.equal(others.length, 1)
    assert.equal(others[0]?.origin, 'http://10.0.0.2:8791')
  })
})

describe('markOfflineDeviceRows', () => {
  it('flags offline peers only; local and unknown origins stay online', () => {
    const rows = markOfflineDeviceRows(
      [
        { id: 'local', kind: 'local', name: '本机' },
        {
          id: 'mine:desk_1',
          kind: 'mine',
          name: '桌上随造',
          origin: 'http://192.168.1.8:8791',
        },
        {
          id: 'other:http://10.0.0.2:8791',
          kind: 'other',
          name: '别人的手机',
          origin: 'http://10.0.0.2:8791',
        },
      ],
      new Set(['http://192.168.1.8:8791']),
    )
    assert.equal(rows[0]?.offline, undefined)
    assert.equal(rows[1]?.offline, true)
    assert.equal(rows[2]?.offline, undefined)
  })
})
