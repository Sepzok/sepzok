import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { latestBackupTime, summarizeStorage } from './summary.ts'
import { storageItemAction, storageItemGroup, type StorageItemKind } from './ids.ts'

function item(kind: StorageItemKind, bytes: number | null) {
  return {
    id: kind, kind, bytes, sourceId: 'sample',
    group: storageItemGroup(kind),
    action: storageItemAction(kind),
  }
}

describe('data overview', () => {
  it('excludes user data, RAM and browser estimates from reclaimable space', () => {
    const items = [item('ram-llm', null), item('app-data', 18), item('tts-cache', 7)]
    const webQuota = { used: 900, quota: 1000 }
    assert.deepEqual(summarizeStorage({ items, webQuota, ram: null }), {
      used: 25, reclaimable: 7,
    })
    assert.deepEqual(summarizeStorage({
      items: [...items, item('llm-pack', 40)], webQuota: null, ram: null,
    }), { used: 65, reclaimable: 47 })
  })

  it('distinguishes unavailable measurements from an empty inventory', () => {
    const base = { webQuota: null, ram: null }
    assert.deepEqual(summarizeStorage({ ...base, items: [] }), { used: 0, reclaimable: 0 })
    for (const bytes of [null, NaN, -1, Infinity]) {
      assert.deepEqual(summarizeStorage({ ...base, items: [item('tts-cache', bytes)] }),
        { used: null, reclaimable: null })
      assert.deepEqual(summarizeStorage({ ...base, items: [item('app-data', bytes)] }),
        { used: null, reclaimable: 0 })
    }
  })

  it('distinguishes no backups from an unreadable list and picks the latest date', () => {
    assert.equal(latestBackupTime([]), null)
    assert.equal(latestBackupTime([{ createdAt: 12 }, { createdAt: 4 }]), 12)
    for (const createdAt of [0, -1, NaN, Infinity, Number.MAX_VALUE]) {
      assert.throws(() => latestBackupTime([{ createdAt }]))
    }
  })
})
