import assert from 'node:assert/strict'
import test from 'node:test'
import { runtimeSource, usageHeader } from './usageSource.ts'

test('preview wins, background stable across retries, template must match exactly', async () => {
  const id = 'private name'
  assert.equal(await usageHeader(runtimeSource(id, true, false)), 'studio')
  assert.equal(await usageHeader(runtimeSource(id, true, true)), 'studio')
  const hint = await usageHeader(runtimeSource(id, false, false, 'sepzok-ledger'))
  assert.match(hint, /^background\.[0-9a-f]{32}\.ledger$/)
  assert.equal(await usageHeader(runtimeSource(id, false, false, 'sepzok-ledger')), hint)
  assert.equal(await usageHeader(runtimeSource(id, false, true, 'sepzok-ledger-extra')),
    hint.replace('background', 'foreground').replace('.ledger', ''))
})
