import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  filterCloudRecords,
  filterLinkedRecords,
  mergeStorageRecord,
  parseStorageSync,
  type StorageRecord,
} from '../web/storageRecords.ts'

describe('StorageSync cloud', () => {
  it('parses three tiers', () => {
    assert.equal(parseStorageSync('local'), 'local')
    assert.equal(parseStorageSync('linked'), 'linked')
    assert.equal(parseStorageSync('cloud'), 'cloud')
    assert.equal(parseStorageSync('other'), 'local')
  })

  it('never puts cloud rows on the OAP wire', () => {
    const rows: StorageRecord[] = [
      {
        package_key: 'pkg',
        key: 'a',
        value: '1',
        updated_at: '2026-01-01T00:00:00.000Z',
        deleted_at: null,
        sync: 'cloud',
      },
      {
        package_key: 'pkg',
        key: 'b',
        value: '2',
        updated_at: '2026-01-01T00:00:00.000Z',
        deleted_at: null,
        sync: 'linked',
      },
    ]
    assert.deepEqual(
      filterLinkedRecords(rows).map((r) => r.key),
      ['b'],
    )
    assert.deepEqual(
      filterCloudRecords(rows).map((r) => r.key),
      ['a'],
    )
  })

  it('merge ignores remote cloud tier', () => {
    const remote: StorageRecord = {
      package_key: 'pkg',
      key: 'k',
      value: 'cloud-val',
      updated_at: '2026-06-01T00:00:00.000Z',
      deleted_at: null,
      sync: 'cloud',
    }
    const result = mergeStorageRecord(undefined, remote)
    assert.equal(result.action, 'noop')
    assert.equal(result.record.sync, 'local')
  })
})
