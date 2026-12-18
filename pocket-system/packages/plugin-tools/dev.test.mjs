import assert from 'node:assert/strict'
import test from 'node:test'
import { runPluginDev } from './dev.mjs'

test('plugin:dev calls example-ping on the mock host', async () => {
  assert.deepEqual(await runPluginDev('example-ping', 'ping'), {
    id: 'example-ping',
    method: 'ping',
  })
})
