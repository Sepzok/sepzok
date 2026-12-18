import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { mediaEntryOn } from './composerEntries.ts'
import { installChannelSlot } from '../capability/query.ts'

function withSlot(capabilities: Record<string, 'on' | 'off' | 'stub'>): void {
  installChannelSlot({ profileId: 'test-composer', capabilities })
}

describe('composer attachment entries', () => {
  it('keeps the plus off when the package has no file plugin', () => {
    withSlot({
      'fileImport.external': 'off',
      'fileImport.systemOpen': 'off',
    })
    assert.equal(mediaEntryOn(), false)
  })

  it('offers the plus for either file entry point', () => {
    withSlot({ 'fileImport.external': 'on', 'fileImport.systemOpen': 'off' })
    assert.equal(mediaEntryOn(), true)
    withSlot({ 'fileImport.external': 'off', 'fileImport.systemOpen': 'on' })
    assert.equal(mediaEntryOn(), true)
  })
})
