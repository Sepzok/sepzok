import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  MINE_DEVICES_KEY,
  appendMineCreateCheckpoint,
  applyMineRecordRemote,
  assertMineCreateLease,
  cancelMineJoin,
  circleForDeviceId,
  clearOpenMineRecordListeners,
  commitMineRecord,
  confirmMineJoin,
  joinMineDevice,
  ensureLocalMineDevice,
  isAppInMineSpace,
  isMineCreateLeaseStale,
  isMineDeviceId,
  lastMineCreateCheckpoint,
  listMineCircleDevices,
  loadMineCreateJob,
  loadMineDevicesStore,
  mayExportAppRecords,
  mayExportAppToMinePeer,
  mineRecordSyncStatus,
  noteOtherPeerDevice,
  isMinePeerOrigin,
  noteMineLocalStorageWrite,
  placeAppInMineSpace,
  proposeMineJoin,
  removeAppFromMineSpace,
  resetMineShareScopeMigrationForTests,
  removeMineDevice,
  renameMineDevice,
  setMineShareScope,
  saveMineCreateJob,
  startMineCreateJob,
  subscribeMineDevices,
  subscribeOpenMinePackage,
  subscribeOpenMineRecord,
  takeMineCreateLease,
  upsertMineDevice,
  clearMineRecordTips,
} from './index.ts'
import '../../../../src/lib/replicaBridge.install.test.ts'
import '../../../../src/lib/mineBridge.install.test.ts'

const here = dirname(fileURLToPath(import.meta.url))

const mem = new Map<string, string>()

beforeEach(() => {
  mem.clear()
  resetMineShareScopeMigrationForTests()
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

describe('E1 device fields', () => {
  it('notes OAP peers as other, never auto-mine', () => {
    const peer = noteOtherPeerDevice({
      deviceId: 'anon_peer_1',
      name: 'AB12',
      origin: 'http://192.168.1.2:48776',
      anonymousId: 'anon_peer_1',
    })
    assert.equal(peer.circle, 'other')
    assert.equal(circleForDeviceId('anon_peer_1'), 'other')
    assert.equal(isMineDeviceId('anon_peer_1'), false)
  })

  it('saves and loads name', () => {
    noteOtherPeerDevice({ deviceId: 'x', name: '书房的电脑' })
    const store = loadMineDevicesStore()
    assert.equal(store.devices[0]?.name, '书房的电脑')
  })
})

describe('E2 first local device', () => {
  it('marks local as mine without confirm', () => {
    const local = ensureLocalMineDevice('手机')
    assert.equal(local.circle, 'mine')
    assert.equal(local.pendingMineJoin, undefined)
    assert.equal(local.name, '手机')
    assert.equal(listMineCircleDevices().length, 1)
  })
})

describe('subscribeMineDevices', () => {
  it('notifies when confirmMineJoin writes the circle', () => {
    ensureLocalMineDevice('手机')
    proposeMineJoin({
      deviceId: 'desk_sub',
      suggestedName: '电脑',
      origin: 'http://10.0.0.9:48776',
    })
    let ticks = 0
    const unsub = subscribeMineDevices(() => {
      ticks += 1
    })
    confirmMineJoin('desk_sub', '书房')
    unsub()
    assert.ok(ticks >= 1)
  })
})

describe('E3 second device mine join', () => {
  it('requires confirm before becoming mine', () => {
    ensureLocalMineDevice('手机')
    const pending = proposeMineJoin({
      deviceId: 'desk_1',
      suggestedName: '电脑',
      origin: 'http://10.0.0.2:48776',
    })
    assert.equal(pending.pendingMineJoin, true)
    assert.equal(pending.circle, 'other')
    assert.equal(isMineDeviceId('desk_1'), false)

    const mine = confirmMineJoin('desk_1', '书房的电脑')
    assert.equal(mine.circle, 'mine')
    assert.equal(mine.name, '书房的电脑')
    assert.equal(mine.pendingMineJoin, undefined)
    assert.equal(isMineDeviceId('desk_1'), true)

    // Re-confirm is idempotent; no second confirm gate.
    const again = confirmMineJoin('desk_1', '书房的电脑')
    assert.equal(again.circle, 'mine')
  })

  it('cancel leaves device as other', () => {
    ensureLocalMineDevice()
    proposeMineJoin({ deviceId: 'd2', suggestedName: '电脑' })
    cancelMineJoin('d2')
    assert.equal(circleForDeviceId('d2'), 'other')
  })

  it('joinMineDevice one-shot requires a name and lands in mine', () => {
    ensureLocalMineDevice('手机')
    assert.throws(() =>
      joinMineDevice({ deviceId: 'desk_j', name: '   ' }),
    )
    const mine = joinMineDevice({
      deviceId: 'desk_j',
      name: '书房的电脑',
      origin: 'http://10.0.0.9:48776',
    })
    assert.equal(mine.circle, 'mine')
    assert.equal(mine.name, '书房的电脑')
    assert.equal(isMineDeviceId('desk_j'), true)
  })

  it('does not use pair-code fields — only deviceId + name', () => {
    ensureLocalMineDevice()
    const p = proposeMineJoin({ deviceId: 'd3', suggestedName: 'Mac' })
    assert.ok(!('pairCode' in p))
  })
})

describe('E4 mine list', () => {
  it('lists only confirmed mine devices by name; remove works', () => {
    ensureLocalMineDevice('手机')
    proposeMineJoin({ deviceId: 'desk', suggestedName: 'x' })
    confirmMineJoin('desk', '书房的电脑')
    noteOtherPeerDevice({ deviceId: 'stranger', name: '别人' })
    const mine = listMineCircleDevices()
    assert.deepEqual(
      mine.map((d) => d.name).sort(),
      ['书房的电脑', '手机'].sort(),
    )
    removeMineDevice('desk')
    assert.equal(isMineDeviceId('desk'), false)
  })
})

describe('E5 others stay other', () => {
  it('peer noteOther never upgrades existing other without propose+confirm', () => {
    noteOtherPeerDevice({ deviceId: 'p', name: 'A' })
    noteOtherPeerDevice({ deviceId: 'p', name: 'B' })
    assert.equal(circleForDeviceId('p'), 'other')
  })
})

describe('E6 mine space apps', () => {
  it('defaults exportable; none and peer filter work', async () => {
    assert.equal(isAppInMineSpace('old-app'), true)
    assert.equal(mayExportAppRecords('old-app'), true)
    assert.equal(mayExportAppToMinePeer('old-app', 'desk'), true)
    removeAppFromMineSpace('old-app')
    assert.equal(mayExportAppRecords('old-app'), false)
    placeAppInMineSpace('old-app')
    assert.equal(mayExportAppRecords('old-app'), true)
    setMineShareScope('peer-only', {
      mode: 'peers',
      peerIds: ['desk'],
    })
    const { filterMineExportableLinkedRecords } = await import(
      '../../../node-nearby/web/hostSync.ts'
    )
    const rows = filterMineExportableLinkedRecords(
      [
        {
          package_key: 'old-app',
          key: 'k',
          value: '1',
          updated_at: '2026-01-01T00:00:00.000Z',
          deleted_at: null,
          sync: 'linked',
        },
        {
          package_key: 'peer-only',
          key: 'k',
          value: '2',
          updated_at: '2026-01-01T00:00:00.000Z',
          deleted_at: null,
          sync: 'linked',
        },
      ],
      'phone',
    )
    assert.equal(rows.length, 1)
    assert.equal(rows[0]?.package_key, 'old-app')
    removeAppFromMineSpace('old-app')
    assert.equal(mayExportAppRecords('old-app'), false)
  })
})

describe('E7–E9 record sync', () => {
  it('fast-forwards when parent matches tip', () => {
    const a = commitMineRecord({
      packageKey: 'notes',
      key: 'n1',
      value: 'hello',
      parentRev: null,
      mineDeviceIds: ['phone', 'desk'],
      localDeviceId: 'phone',
    })
    const b = commitMineRecord({
      packageKey: 'notes',
      key: 'n1',
      value: 'hello world',
      parentRev: a.rev,
      mineDeviceIds: ['phone', 'desk'],
      localDeviceId: 'desk',
    })
    const r = applyMineRecordRemote(a, b)
    assert.equal(r.action, 'update')
    assert.equal(r.record.value, 'hello world')
    assert.equal(r.record.rev, b.rev)
  })

  it('dual-offline same parent different bodies → conflict', () => {
    const base = commitMineRecord({
      packageKey: 'notes',
      key: 'n1',
      value: 'base',
      parentRev: null,
      mineDeviceIds: ['phone', 'desk'],
      localDeviceId: 'phone',
    })
    const a = commitMineRecord({
      packageKey: 'notes',
      key: 'n1',
      value: 'phone edit',
      parentRev: base.rev,
      mineDeviceIds: ['phone', 'desk'],
      localDeviceId: 'phone',
    })
    const b = commitMineRecord({
      packageKey: 'notes',
      key: 'n1',
      value: 'desk edit',
      parentRev: base.rev,
      mineDeviceIds: ['phone', 'desk'],
      localDeviceId: 'desk',
    })
    const r = applyMineRecordRemote(a, b, { bothWereOffline: true })
    assert.equal(r.action, 'conflict')
    assert.ok(r.conflict)
  })

  it('online fork uses later updatedAt without conflict UI', () => {
    const base = commitMineRecord({
      packageKey: 'notes',
      key: 'n1',
      value: 'base',
      parentRev: null,
      mineDeviceIds: ['phone', 'desk'],
      localDeviceId: 'phone',
    })
    const a = {
      ...commitMineRecord({
        packageKey: 'notes',
        key: 'n1',
        value: 'a',
        parentRev: base.rev,
        mineDeviceIds: ['phone', 'desk'],
        localDeviceId: 'phone',
        now: '2026-01-01T00:00:00.000Z',
      }),
    }
    const b = commitMineRecord({
      packageKey: 'notes',
      key: 'n1',
      value: 'b',
      parentRev: base.rev,
      mineDeviceIds: ['phone', 'desk'],
      localDeviceId: 'desk',
      now: '2026-01-01T00:01:00.000Z',
    })
    const r = applyMineRecordRemote(a, b, { bothWereOffline: false })
    assert.equal(r.action, 'update')
    assert.equal(r.record.value, 'b')
  })
})

describe('E10 open record refresh', () => {
  it('notifies subscribers when a newer rev applies', () => {
    clearOpenMineRecordListeners()
    const seen: string[] = []
    const unsub = subscribeOpenMineRecord('notes', 'n1', (rev) => {
      seen.push(rev.value)
    })
    const a = commitMineRecord({
      packageKey: 'notes',
      key: 'n1',
      value: 'v1',
      parentRev: null,
      mineDeviceIds: ['phone', 'desk'],
      localDeviceId: 'phone',
    })
    const b = commitMineRecord({
      packageKey: 'notes',
      key: 'n1',
      value: 'v2',
      parentRev: a.rev,
      mineDeviceIds: ['phone', 'desk'],
      localDeviceId: 'desk',
    })
    applyMineRecordRemote(a, b)
    assert.deepEqual(seen, ['v2'])
    assert.equal(mineRecordSyncStatus({ pendingDeliver: [] }), 'synced')
    assert.equal(
      mineRecordSyncStatus({ pendingDeliver: ['desk'] }),
      'peer_pending',
    )
    assert.equal(
      mineRecordSyncStatus({ pendingDeliver: [], conflict: true }),
      'conflict',
    )
    unsub()
    clearOpenMineRecordListeners()
  })

  it('package subscribe + local write tip notify open viewers', () => {
    clearOpenMineRecordListeners()
    clearMineRecordTips()
    ensureLocalMineDevice()
    placeAppInMineSpace('notes')
    const seen: string[] = []
    const unsub = subscribeOpenMinePackage('notes', (rev) => {
      seen.push(`${rev.key}:${rev.value}`)
    })
    const rev = noteMineLocalStorageWrite({
      packageKey: 'notes',
      key: 'n1',
      value: 'live',
    })
    assert.ok(rev)
    assert.deepEqual(seen, ['n1:live'])
    unsub()
    removeAppFromMineSpace('notes')
    clearOpenMineRecordListeners()
    clearMineRecordTips()
  })
})

describe('mine peer origin + mineSpaceOnly path', () => {
  it('isMinePeerOrigin only for confirmed mine devices with origin', () => {
    ensureLocalMineDevice()
    upsertMineDevice({
      deviceId: 'desk_1',
      name: '电脑',
      circle: 'mine',
      origin: 'http://192.168.1.8:8791',
      joinedAt: Date.now(),
    })
    assert.equal(isMinePeerOrigin('http://192.168.1.8:8791'), true)
    assert.equal(isMinePeerOrigin('http://192.168.1.8:8791/'), true)
    assert.equal(isMinePeerOrigin('http://10.0.0.1:1'), false)
  })

  it('syncMinePeerStorage rejects peers not in the mine circle', async () => {
    const { syncMinePeerStorage } = await import('./peerSync.ts')
    ensureLocalMineDevice()
    noteOtherPeerDevice({
      deviceId: 'other_1',
      name: '别人',
      origin: 'http://10.0.0.9:8791',
    })
    const r = await syncMinePeerStorage({
      peerOrigin: 'http://10.0.0.9:8791',
      ownerToken: 'tok',
    })
    assert.equal(r.ok, false)
    if (!r.ok) assert.match(r.error, /not a confirmed mine device/)
  })

  it('other-peer hostSync excludes mine-space packages from push filter', async () => {
    placeAppInMineSpace('mine.notes')
    setMineShareScope('shared.chat', { mode: 'none' })
    const { filterMineExportableLinkedRecords } = await import(
      '../../../node-nearby/web/hostSync.ts'
    )
    const { filterLinkedRecords } = await import(
      '../../../node-nearby/web/storageRecords.ts'
    )
    const rows = [
      {
        package_key: 'mine.notes',
        key: 'a',
        value: '1',
        updated_at: '2026-01-01T00:00:00.000Z',
        sync: 'linked' as const,
      },
      {
        package_key: 'shared.chat',
        key: 'b',
        value: '2',
        updated_at: '2026-01-01T00:00:00.000Z',
        sync: 'linked' as const,
      },
    ]
    const mineOnly = filterMineExportableLinkedRecords(rows)
    assert.equal(mineOnly.length, 1)
    assert.equal(mineOnly[0]?.package_key, 'mine.notes')
    const otherPush = filterLinkedRecords(rows).filter(
      (r) => !mayExportAppRecords(r.package_key),
    )
    assert.equal(otherPush.length, 1)
    assert.equal(otherPush[0]?.package_key, 'shared.chat')
  })
})

describe('E12 feature edition stays studio merge', () => {
  it('does not route feature files through mine record sync', () => {
    const recordSync = readFileSync(join(here, 'recordSync.ts'), 'utf8')
    assert.doesNotMatch(recordSync, /editionFromFiles|tipDigest/)
    const align = readFileSync(join(here, '../edition/align.ts'), 'utf8')
    assert.match(align, /diverge/)
    assert.match(align, /fast_forward|ahead/)
    const linked = readFileSync(
      join(here, '../../../node-linked/web/components/useLinkedPeerAppOpen.ts'),
      'utf8',
    )
    assert.match(linked, /outcome === 'diverge'/)
    assert.match(linked, /onEditApp/)
  })
})

describe('E11 create job lease', () => {
  it('rejects stale token after takeover', () => {
    const job = startMineCreateJob({
      jobId: 'j1',
      appId: 'app1',
      runnerDeviceId: 'phone',
      leaseHome: 'phone',
    })
    appendMineCreateCheckpoint(job.leaseToken, 'phone', {
      fileDigests: { 'index.html': 'abc' },
      toolArgsJson: JSON.stringify({ path: 'index.html', contents: '<h1/>' }),
    })
    const held = loadMineCreateJob()!
    held.heartbeatAt = Date.now() - 60_000
    saveMineCreateJob(held)
    assert.equal(isMineCreateLeaseStale(held), true)
    const taken = takeMineCreateLease('desk')
    assert.ok(taken)
    assert.equal(taken!.runnerDeviceId, 'desk')
    assert.ok(taken!.leaseToken > job.leaseToken)
    assert.throws(() => assertMineCreateLease(job.leaseToken, 'phone'))
    const last = lastMineCreateCheckpoint(taken!)
    assert.equal(last?.fileDigests['index.html'], 'abc')
    assert.match(String(last?.toolArgsJson), /contents/)
  })
})

describe('renameMineDevice', () => {
  it('renames a known device; blank name or unknown id is rejected', () => {
    upsertMineDevice({
      deviceId: 'desk_rename',
      name: '电脑',
      circle: 'mine',
      origin: 'http://192.168.1.8:8791',
      joinedAt: Date.now(),
    })
    assert.equal(renameMineDevice('desk_rename', '  书房电脑 '), true)
    assert.equal(
      loadMineDevicesStore().devices.find((d) => d.deviceId === 'desk_rename')
        ?.name,
      '书房电脑',
    )
    assert.equal(renameMineDevice('desk_rename', '   '), false)
    assert.equal(renameMineDevice('missing', '新名字'), false)
    assert.equal(
      loadMineDevicesStore().devices.find((d) => d.deviceId === 'desk_rename')
        ?.name,
      '书房电脑',
    )
  })
})
