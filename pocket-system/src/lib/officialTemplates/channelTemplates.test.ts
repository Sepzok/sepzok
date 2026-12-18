import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  isOfficialBuiltinShelfEnabled,
  listOfficialTemplatesForChannel,
} from './channelTemplates.ts'

describe('official builtin shelf gate', () => {
  it('keeps the product shelf off until templates are reorganized', () => {
    assert.equal(isOfficialBuiltinShelfEnabled(), false)
    assert.deepEqual(
      listOfficialTemplatesForChannel({
        sourceFilter: 'builtin',
        category: 'apps',
        allowHeavy: true,
        cloudOn: false,
      }),
      [],
    )
  })
})
