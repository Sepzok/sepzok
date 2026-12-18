import assert from 'node:assert/strict'
import test from 'node:test'
import { preferredInstallChannel } from './install-channel-pref.mjs'

const ids = ['android-cn-sideload', 'android-cn-store', 'debug']

test('no query keeps the first listed channel', () => {
  assert.deepEqual(preferredInstallChannel(ids, ''), {
    channelId: 'android-cn-sideload',
    missing: false,
  })
})

test('query selects that channel', () => {
  assert.deepEqual(preferredInstallChannel(ids, '?channel=android-cn-store'), {
    channelId: 'android-cn-store',
    missing: false,
  })
})

test('unknown query does not snap to another channel', () => {
  assert.deepEqual(preferredInstallChannel(ids, '?channel=android-oss-sideload'), {
    channelId: '',
    missing: true,
  })
})
