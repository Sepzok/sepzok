import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  bumpPackagePatch,
  contentDigest,
  findMergeBase,
  recordLocalFeatureEdition,
  type EditionStoreIo,
} from './index.ts'

function memoryIo(): EditionStoreIo & { map: Map<string, string> } {
  const map = new Map<string, string>()
  return {
    map,
    get: (k) => map.get(k) ?? null,
    set: (k, v) => {
      map.set(k, v)
    },
  }
}

describe('linked feature edition digest', () => {
  it('ignores generated icon png paths', () => {
    const a = contentDigest({
      'index.html': '<p>a</p>',
      'icons/32.png': 'x',
    })
    const b = contentDigest({ 'index.html': '<p>a</p>' })
    assert.equal(a, b)
  })

  it('bumps patch semver', () => {
    assert.equal(bumpPackagePatch('1.2.3'), '1.2.4')
    assert.equal(bumpPackagePatch(''), '1.0.0')
  })
})

describe('recordLocalFeatureEdition', () => {
  it('chains parents on successive saves', () => {
    const io = memoryIo()
    const pk = 'pkg.local'
    const e1 = recordLocalFeatureEdition({
      packageKey: pk,
      files: { f: '1' },
      packageVersion: '1.0.0',
      io,
    })
    const e2 = recordLocalFeatureEdition({
      packageKey: pk,
      files: { f: '2' },
      packageVersion: '1.0.1',
      io,
    })
    assert.ok(e1 && e2)
    assert.deepEqual(e2!.parents, [e1!.digest])
    assert.equal(findMergeBase(
      { packageKey: pk, tipDigest: e2!.digest, editions: [e1!, e2!] },
      e2!.digest,
      e1!.digest,
    ), e1!.digest)
  })
})
