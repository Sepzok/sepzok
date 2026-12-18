import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import {
  REMOTE_PROPOSALS_KEY,
  acceptRemoteProposal,
  applyAcceptedProposalToLocalTip,
  listPendingRemoteProposalsForAuthority,
  mayWriteAuthorityTipFromProposal,
  rejectRemoteProposal,
  submitRemoteProposal,
} from './remoteProposal.ts'
import { MINE_DEVICES_KEY, ensureLocalMineDevice, joinMineDevice } from '../mineBridge.ts'
import '../mineBridge.install.test.ts'
import '../replicaBridge.install.test.ts'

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
  void REMOTE_PROPOSALS_KEY
  void MINE_DEVICES_KEY
  ensureLocalMineDevice('本机')
})

describe('remoteProposal', () => {
  it('pending cannot write tip; accept unlocks; mine origin forbidden', () => {
    const row = submitRemoteProposal({
      packageKey: 'demo.app',
      packageName: '演示',
      toAuthorityOrigin: 'http://10.0.0.9:8791',
      fromDeviceId: 'guest',
      summary: '改了笔记',
    })
    assert.equal(mayWriteAuthorityTipFromProposal(row.id), false)
    assert.ok(acceptRemoteProposal(row.id))
    assert.equal(mayWriteAuthorityTipFromProposal(row.id), true)

    joinMineDevice({
      deviceId: 'mine_peer',
      name: '我的桌面',
      origin: 'http://192.168.1.8:8791',
    })
    assert.throws(
      () =>
        submitRemoteProposal({
          packageKey: 'demo.app',
          packageName: '演示',
          toAuthorityOrigin: 'http://192.168.1.8:8791',
          fromDeviceId: 'guest',
          summary: '不应发给自己',
        }),
      /proposal_mine_forbidden/,
    )
    assert.ok(rejectRemoteProposal)
  })

  it('authority inbox filters outbound; apply requires accepted', async () => {
    const local = 'http://10.0.0.2:8791'
    const other = 'http://10.0.0.9:8791'
    submitRemoteProposal({
      packageKey: 'demo.app',
      packageName: '演示',
      toAuthorityOrigin: other,
      fromDeviceId: 'guest',
      summary: '发给别人',
    })
    const forMe = submitRemoteProposal({
      packageKey: 'demo.app',
      packageName: '演示',
      toAuthorityOrigin: local,
      fromDeviceId: 'guest',
      summary: '发给本机',
      storagePatch: {},
    })
    assert.equal(listPendingRemoteProposalsForAuthority([local]).length, 1)
    assert.equal(listPendingRemoteProposalsForAuthority([local])[0]?.id, forMe.id)
    assert.equal(listPendingRemoteProposalsForAuthority([other]).length, 1)

    const before = await applyAcceptedProposalToLocalTip(forMe.id)
    assert.equal(before.ok, false)
    acceptRemoteProposal(forMe.id)
    const after = await applyAcceptedProposalToLocalTip(forMe.id)
    assert.equal(after.ok, true)
  })
})
