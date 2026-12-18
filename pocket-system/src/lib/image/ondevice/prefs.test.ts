import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { IMAGE_ONDEVICE_FAST_ID } from './ids.ts'
import {
  loadOnDeviceImagePrefs,
  markOnDeviceImagePackActive,
  markOnDeviceImagePackInstalled,
  markOnDeviceImagePackRemoved,
} from './prefs.ts'

const mem = new Map<string, string>()

function installStorage(): void {
  mem.clear()
  ;(globalThis as { localStorage?: Storage }).localStorage = {
    get length() {
      return mem.size
    },
    clear() {
      mem.clear()
    },
    getItem(key: string) {
      return mem.has(key) ? mem.get(key)! : null
    },
    setItem(key: string, value: string) {
      mem.set(key, value)
    },
    removeItem(key: string) {
      mem.delete(key)
    },
    key() {
      return null
    },
  } as Storage
}

describe('on-device image prefs', { concurrency: false }, () => {
  beforeEach(() => {
    installStorage()
  })
  afterEach(() => {
    mem.clear()
  })

  it('installs without selecting and keeps an explicit empty active pack', () => {
    markOnDeviceImagePackInstalled(IMAGE_ONDEVICE_FAST_ID, { select: false })
    assert.deepEqual(loadOnDeviceImagePrefs(), {
      installedPackIds: [IMAGE_ONDEVICE_FAST_ID],
      activePackId: '',
    })
    markOnDeviceImagePackActive(IMAGE_ONDEVICE_FAST_ID)
    assert.equal(loadOnDeviceImagePrefs().activePackId, IMAGE_ONDEVICE_FAST_ID)
    markOnDeviceImagePackActive('')
    assert.equal(loadOnDeviceImagePrefs().activePackId, '')
    assert.deepEqual(loadOnDeviceImagePrefs().installedPackIds, [IMAGE_ONDEVICE_FAST_ID])
  })

  it('treats legacy rows without activePackId as enabled', () => {
    localStorage.setItem(
      'sepzok.image.ondevice.v1',
      JSON.stringify({ installedPackIds: [IMAGE_ONDEVICE_FAST_ID] }),
    )
    assert.equal(loadOnDeviceImagePrefs().activePackId, IMAGE_ONDEVICE_FAST_ID)
  })

  it('selects by default when marking installed', () => {
    markOnDeviceImagePackInstalled(IMAGE_ONDEVICE_FAST_ID)
    assert.equal(loadOnDeviceImagePrefs().activePackId, IMAGE_ONDEVICE_FAST_ID)
    markOnDeviceImagePackRemoved(IMAGE_ONDEVICE_FAST_ID)
    assert.deepEqual(loadOnDeviceImagePrefs(), {
      installedPackIds: [],
      activePackId: '',
    })
  })
})
