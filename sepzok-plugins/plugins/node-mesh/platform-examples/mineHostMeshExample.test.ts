import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { overlayExampleLocale } from '../../../src/lib/agent/localeOverlay.ts'
import { getBuiltinConstraintPack } from '../../../src/lib/agent/constraints/active.ts'
import { registerExtraConstraintExample } from '../../../src/lib/agent/constraints/extraExamples.ts'
import { mineHostMeshExample, mineHostMeshExampleEn } from './mineHostMeshExample.ts'

describe('plugin constraint examples', () => {
  it('stays out of the core pack until node-mesh registers it', () => {
    assert.equal(
      getBuiltinConstraintPack().examples.some((row) => row.id === 'mine-host-mesh'),
      false,
    )
    const drop = registerExtraConstraintExample(
      mineHostMeshExample,
      mineHostMeshExampleEn,
    )
    const row = getBuiltinConstraintPack().examples.find(
      (item) => item.id === 'mine-host-mesh',
    )
    assert.ok(row)
    assert.match(row!.body, /reply\.chat/)
    assert.match(row!.body, /Do not invent peer origins/)
    assert.match(row!.body, /Multi-peer:/)
    assert.doesNotMatch(row!.body, /settings\.mine|probe\.|host-rpc/)
    const en = overlayExampleLocale(row!, 'en')
    assert.match(en.body ?? '', /Host on-device chat is required/)
    assert.equal(en.title, 'Mine host capability mesh')
    drop()
    assert.equal(
      getBuiltinConstraintPack().examples.some((item) => item.id === 'mine-host-mesh'),
      false,
    )
  })
})
