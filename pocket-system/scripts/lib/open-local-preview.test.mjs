import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

describe('open-local-preview', () => {
  it('is used by enter/return perf harnesses after --record', () => {
    const lib = readFileSync(join(here, 'open-local-preview.mjs'), 'utf8')
    assert.match(lib, /assertLocalPreviewReadable/)
    assert.match(lib, /openLocalPreview/)
    assert.match(lib, /打不开网页/)
    assert.match(lib, /spawnSync\('open'/)
    for (const name of [
      'studio-enter-perf.mjs',
      'settings-enter-perf.mjs',
      'home-return-grid-perf.mjs',
    ]) {
      const script = readFileSync(join(here, '..', name), 'utf8')
      assert.match(script, /openLocalPreview/, name)
      assert.match(script, /assertLocalPreviewReadable|open-local-preview/, name)
    }
  })
})
