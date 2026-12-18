import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { FIXTURE_A, FIXTURE_B } from './workspaceCrossing.fixtures.ts'
import {
  filesToSeedNativeWorkspace,
  shouldSeedNativeWorkspace,
  slimWorkingSet,
} from './workingSetRelease.ts'
import { createEmptyApp } from '../db.ts'
import { EXTERNAL_BIN_STUB_HEAD } from './workspaceCrossing.ts'

describe('workingSetRelease', () => {
  it('keeps only the open file and stubs a data URL open file', () => {
    const slim = slimWorkingSet(FIXTURE_A, 'index.html')
    assert.deepEqual(Object.keys(slim), ['index.html'])
    assert.equal(slim['index.html'], FIXTURE_A['index.html'])
    const binOpen = slimWorkingSet(FIXTURE_A, 'assets/photo.bin')
    assert.deepEqual(Object.keys(binOpen), ['assets/photo.bin'])
    assert.ok(binOpen['assets/photo.bin']?.startsWith(EXTERNAL_BIN_STUB_HEAD))
  })

  it('shouldSeedNativeWorkspace only for empty or starter disk', () => {
    assert.equal(shouldSeedNativeWorkspace(null), true)
    assert.equal(shouldSeedNativeWorkspace({}), true)
    const starter = createEmptyApp('x').files
    assert.equal(shouldSeedNativeWorkspace(starter), true)
    const real = {
      'index.html': '<main id="app"><h1>记花销</h1></main>',
      'main.js': 'void 0',
    }
    assert.equal(shouldSeedNativeWorkspace(real), false)
    const memory = { 'index.html': '<h1>memory</h1>' }
    assert.equal(
      filesToSeedNativeWorkspace({ ok: false }, memory),
      null,
    )
    assert.equal(
      filesToSeedNativeWorkspace({ ok: true, disk: real }, memory),
      null,
    )
    assert.equal(
      filesToSeedNativeWorkspace({ ok: true, disk: {} }, memory),
      memory,
    )
  })

  it('keeps a nested entry from fixture B', () => {
    const slim = slimWorkingSet(FIXTURE_B, 'pages/home.html')
    assert.deepEqual(Object.keys(slim), ['pages/home.html'])
    assert.ok(!('media/cover.bin' in slim))
  })
})
