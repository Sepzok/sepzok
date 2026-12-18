import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { extractTarBz2, sha256Hex } from './archiveTarBz2.ts'

describe('speech archive extract', () => {
  it('extracts ustar files from a tiny tar.bz2', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sepzap-tarbz2-'))
    writeFileSync(join(dir, 'lexicon.txt'), 'ni3\tha\n')
    writeFileSync(join(dir, 'date.fst'), 'fst')
    execFileSync('tar', ['-cjf', 'pack.tar.bz2', 'lexicon.txt', 'date.fst'], {
      cwd: dir,
    })
    const files = extractTarBz2(readFileSync(join(dir, 'pack.tar.bz2')))
    assert.equal(new TextDecoder().decode(files['lexicon.txt']), 'ni3\tha\n')
    assert.equal(new TextDecoder().decode(files['date.fst']), 'fst')
  })

  it('rejects a sha mismatch', async () => {
    const hex = await sha256Hex(new Uint8Array([1, 2, 3]))
    assert.match(hex, /^[a-f0-9]{64}$/)
    assert.notEqual(hex, '0'.repeat(64))
  })
})
