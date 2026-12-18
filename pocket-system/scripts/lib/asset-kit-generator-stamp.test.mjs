import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  generatorHash,
  isGeneratedSourceStale,
} from './asset-kit-generator-stamp.mjs'

function fixture(genText) {
  const root = mkdtempSync(join(tmpdir(), 'ak-stamp-'))
  const scriptsDir = join(root, 'scripts')
  const sharedDir = join(root, 'shared')
  mkdirSync(scriptsDir)
  mkdirSync(sharedDir)
  writeFileSync(join(scriptsDir, 'gen.mjs'), genText)
  writeFileSync(join(sharedDir, 'src.js'), '/* body */')
  return { scriptsDir, sharedDir }
}

const m = { id: 'x', source: 'src.js', generate: 'gen.mjs' }

test('source without a stamp is stale', () => {
  const { scriptsDir, sharedDir } = fixture('a')
  assert.equal(
    isGeneratedSourceStale(m, { sharedDir, scriptsDir, stamps: {} }),
    true,
  )
})

test('stamp matching current generator is fresh; changed generator is stale', () => {
  const { scriptsDir, sharedDir } = fixture('a')
  const stamps = { 'src.js': generatorHash(join(scriptsDir, 'gen.mjs')) }
  assert.equal(
    isGeneratedSourceStale(m, { sharedDir, scriptsDir, stamps }),
    false,
  )
  writeFileSync(join(scriptsDir, 'gen.mjs'), 'b')
  assert.equal(
    isGeneratedSourceStale(m, { sharedDir, scriptsDir, stamps }),
    true,
  )
})

test('missing source is not stale (hosted fetch path owns it)', () => {
  const { scriptsDir, sharedDir } = fixture('a')
  assert.equal(
    isGeneratedSourceStale(
      { ...m, source: 'nope.js' },
      { sharedDir, scriptsDir, stamps: {} },
    ),
    false,
  )
})
