import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import { removeHomeDevice } from '../web/home/removeHomeDevice.ts'
import type { HomeDeviceRow } from '../../../src/lib/home/homeDeviceRow.ts'
import { MINE_DEVICES_KEY, ensureLocalMineDevice, getMineDevice, joinMineDevice, isMineDeviceId } from '../../../src/lib/mineBridge.ts'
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

describe('removeHomeDevice', () => {
  it('local is a no-op', () => {
    const calls: string[] = []
    const row: HomeDeviceRow = {
      id: 'local',
      kind: 'local',
      name: '本机',
    }
    const result = removeHomeDevice(row, {
      forgetPeer: () => calls.push('forget'),
      setMinePeer: () => calls.push('mine'),
      replicaAvailable: () => true,
    })
    assert.equal(result.ok, false)
    assert.deepEqual(calls, [])
  })

  it('mine removes circle entry, clears mine flag, and forgets peer', () => {
    ensureLocalMineDevice('手机')
    joinMineDevice({
      deviceId: 'desk_1',
      name: '桌上随造',
      origin: 'http://192.168.1.8:8791/',
    })
    assert.ok(isMineDeviceId('desk_1'))

    const calls: Array<{ kind: string; origin: string; mine?: boolean }> = []
    const row: HomeDeviceRow = {
      id: 'mine:desk_1',
      kind: 'mine',
      name: '桌上随造',
      origin: 'http://192.168.1.8:8791',
      deviceId: 'desk_1',
    }
    const result = removeHomeDevice(row, {
      forgetPeer: (origin) => calls.push({ kind: 'forget', origin }),
      setMinePeer: (origin, mine) =>
        calls.push({ kind: 'setMine', origin, mine }),
      replicaAvailable: () => true,
    })

    assert.equal(result.ok, true)
    assert.equal(result.deviceId, 'desk_1')
    assert.equal(result.origin, 'http://192.168.1.8:8791')
    assert.equal(getMineDevice('desk_1'), null)
    assert.equal(isMineDeviceId('desk_1'), false)
    assert.deepEqual(calls, [
      { kind: 'setMine', origin: 'http://192.168.1.8:8791', mine: false },
      { kind: 'forget', origin: 'http://192.168.1.8:8791' },
    ])
  })

  it('other forgets peer without touching mine circle', () => {
    ensureLocalMineDevice('手机')
    const calls: string[] = []
    const row: HomeDeviceRow = {
      id: 'other:http://10.0.0.2:8791',
      kind: 'other',
      name: '邻居',
      origin: 'http://10.0.0.2:8791/',
    }
    const result = removeHomeDevice(row, {
      forgetPeer: (origin) => calls.push(origin),
      setMinePeer: () => {
        throw new Error('setMinePeer should not run for other')
      },
      replicaAvailable: () => true,
    })
    assert.equal(result.ok, true)
    assert.equal(result.origin, 'http://10.0.0.2:8791')
    assert.deepEqual(calls, ['http://10.0.0.2:8791'])
  })

  it('skips replica calls when replica unavailable', () => {
    ensureLocalMineDevice('手机')
    joinMineDevice({
      deviceId: 'desk_2',
      name: '电脑',
      origin: 'http://192.168.1.9:8791',
    })
    const calls: string[] = []
    const result = removeHomeDevice(
      {
        id: 'mine:desk_2',
        kind: 'mine',
        name: '电脑',
        origin: 'http://192.168.1.9:8791',
        deviceId: 'desk_2',
      },
      {
        forgetPeer: () => calls.push('forget'),
        setMinePeer: () => calls.push('mine'),
        replicaAvailable: () => false,
      },
    )
    assert.equal(result.ok, true)
    assert.equal(getMineDevice('desk_2'), null)
    assert.deepEqual(calls, [])
  })
})
