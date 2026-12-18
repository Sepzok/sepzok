import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  MINE_DEVICE_PAIR_PREFIX,
  encodeMineDevicePairPayload,
  parseMineDevicePairPayload,
  looksLikeMineDevicePair,
} from './pairPayload.ts'
import { proposeMineJoinFromPairText, ensureLocalMineDevice } from './index.ts'
import '../../../../src/lib/replicaBridge.install.test.ts'

const mem = new Map<string, string>()

function installMemStorage() {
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
}

describe('mine device pair payload', () => {
  it('round-trips deviceId origin anonymousId name', () => {
    const text = encodeMineDevicePairPayload({
      deviceId: 'desk_1',
      suggestedName: '书房的电脑',
      origin: 'http://10.0.0.2:48776/',
      anonymousId: 'anon_desk',
    })
    assert.ok(text.startsWith(MINE_DEVICE_PAIR_PREFIX))
    const parsed = parseMineDevicePairPayload(text)
    assert.equal(parsed.ok, true)
    if (!parsed.ok) return
    assert.equal(parsed.draft.deviceId, 'desk_1')
    assert.equal(parsed.draft.suggestedName, '书房的电脑')
    assert.equal(parsed.draft.origin, 'http://10.0.0.2:48776')
    assert.equal(parsed.draft.anonymousId, 'anon_desk')
  })

  it('rejects linked / lan / mine-connect prefixes', () => {
    assert.equal(looksLikeMineDevicePair('sepzap-lan:v1:xyz'), false)
    assert.equal(
      parseMineDevicePairPayload('sepzok-mine:v1:{"sepzokMine":"v1"}').ok,
      false,
    )
    assert.equal(parseMineDevicePairPayload('pair-code-9999').ok, false)
    assert.throws(
      () => proposeMineJoinFromPairText('pair-code-9999'),
      /not_mine_device_pair|mine device pair/,
    )
    assert.throws(
      () =>
        proposeMineJoinFromPairText(
          'sepzok-mine:v1:{"sepzokMine":"v1","deviceId":"x"}',
        ),
      /not_mine_device_pair|mine device pair/,
    )
  })

  it('proposeMineJoinFromPairText lands pending mine join', () => {
    installMemStorage()
    ensureLocalMineDevice('手机')
    const text = encodeMineDevicePairPayload({
      deviceId: 'desk_paste',
      suggestedName: '电脑',
      origin: 'http://10.0.0.9:48776',
    })
    const pending = proposeMineJoinFromPairText(text)
    assert.equal(pending.pendingMineJoin, true)
    assert.equal(pending.circle, 'other')
    assert.equal(pending.deviceId, 'desk_paste')
  })

  it('drops technical name fields from the pair payload', () => {
    const anon = 'anon_abcdef0123456789abcdef01234567'
    const text = encodeMineDevicePairPayload({
      deviceId: anon,
      suggestedName: anon,
      origin: 'http://10.0.0.9:48776',
      anonymousId: anon,
    })
    const parsed = parseMineDevicePairPayload(text)
    assert.equal(parsed.ok, true)
    if (parsed.ok) {
      assert.equal(parsed.draft.suggestedName, '设备')
    }
  })
})
