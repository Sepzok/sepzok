import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { mulberry32, writeTextIfChanged } from './seeded-random.mjs'

describe('seeded-random', () => {
  it('replays the same stream for the same seed', () => {
    const a = mulberry32(0x53465831)
    const b = mulberry32(0x53465831)
    const seqA = Array.from({ length: 8 }, () => a())
    const seqB = Array.from({ length: 8 }, () => b())
    assert.deepEqual(seqA, seqB)
    assert.ok(seqA.every((n) => n >= 0 && n < 1))
  })

  it('does not write when the file already matches', () => {
    const dir = mkdtempSync(join(tmpdir(), 'seeded-random-'))
    const path = join(dir, 'out.txt')
    writeFileSync(path, 'same', 'utf8')
    assert.equal(writeTextIfChanged(path, 'same', 'utf8'), false)
    assert.equal(writeTextIfChanged(path, 'next', 'utf8'), true)
    assert.equal(readFileSync(path, 'utf8'), 'next')
  })
})
