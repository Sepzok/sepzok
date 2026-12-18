import assert from 'node:assert/strict'
import { describe, it, beforeEach } from 'node:test'
import { setCloudSessionToken } from '../cloud/prefs.ts'
import {
  MINE_OBJECTS_KEY,
  createMineObject,
  disableMineObject,
  listMineObjects,
  buildMineObjectPairText,
  currentMineObjectsAccountKey,
} from './index.ts'
import { parseMineDevicePairPayload } from '../mineBridge.ts'
import '../mineBridge.install.test.ts'
import '../replicaBridge.install.test.ts'

const mem = new Map<string, string>()

function installMemStorage() {
  mem.clear()
  const store: Storage = {
    get length() {
      return mem.size
    },
    clear() {
      mem.clear()
    },
    getItem(key: string) {
      return mem.has(key) ? mem.get(key)! : null
    },
    key(index: number) {
      return [...mem.keys()][index] ?? null
    },
    removeItem(key: string) {
      mem.delete(key)
    },
    setItem(key: string, value: string) {
      mem.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
    writable: true,
  })
}

describe('mine objects (account web)', () => {
  beforeEach(() => {
    installMemStorage()
    setCloudSessionToken(null, 'test')
  })

  it('requires login to create', () => {
    assert.equal(currentMineObjectsAccountKey(), null)
    assert.throws(() => createMineObject({ name: '工作室-1' }), /login required/)
  })

  it('creates active object and pair string for stage-1 join', () => {
    setCloudSessionToken('e2e-mock-session')
    const obj = createMineObject({
      name: '书房服务器',
      origin: 'https://example.test:9443',
    })
    assert.equal(obj.status, 'active')
    assert.ok(obj.deviceId)
    const listed = listMineObjects()
    assert.equal(listed.length, 1)
    assert.equal(listed[0]!.name, '书房服务器')
    const text = buildMineObjectPairText(obj)
    const parsed = parseMineDevicePairPayload(text)
    assert.equal(parsed.ok, true)
    if (parsed.ok) {
      assert.equal(parsed.draft.deviceId, obj.deviceId)
      assert.equal(parsed.draft.origin, 'https://example.test:9443')
    }
    assert.ok(mem.get(MINE_OBJECTS_KEY))
  })

  it('disable hides from active list and blocks pair text', () => {
    setCloudSessionToken('e2e-mock-session')
    const obj = createMineObject({ name: '临时' })
    disableMineObject(obj.id)
    assert.equal(listMineObjects().length, 0)
    assert.equal(listMineObjects({ includeDisabled: true }).length, 1)
    assert.throws(
      () => buildMineObjectPairText({ ...obj, status: 'disabled' }),
      /disabled/,
    )
  })

  it('different session does not see other account objects', () => {
    setCloudSessionToken('acct-a')
    createMineObject({ name: 'A' })
    setCloudSessionToken('acct-b')
    assert.equal(listMineObjects().length, 0)
  })
})
