import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  appStorageFilePayload,
  assertAppStorageSnapshot,
  assertAppStorageValue,
} from './appStoragePayload.ts'

const file =
  'data:image/jpeg;base64,' + 'A'.repeat(32)

describe('app storage file payload', () => {
  it('accepts short records', () => {
    assert.equal(appStorageFilePayload('{"n":1}'), false)
    assert.doesNotThrow(() => assertAppStorageValue('买菜 12'))
  })

  it('rejects a file data URL', () => {
    assert.equal(appStorageFilePayload(file), true)
    assert.throws(() => assertAppStorageValue(file), /应用存储|app storage/i)
  })

  it('rejects a file nested in a record', () => {
    assert.throws(
      () => assertAppStorageSnapshot({ note: 'ok', photo: file }),
      /应用存储|app storage/i,
    )
  })

  it('ignores a short mention that is not a payload', () => {
    assert.equal(appStorageFilePayload('see data:image/png;base64,abcd'), false)
  })
})
