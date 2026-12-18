import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

function generate(script) {
  const r = spawnSync(process.execPath, [join(ROOT, 'scripts', script)], {
    encoding: 'utf8',
    cwd: ROOT,
  })
  assert.equal(r.status, 0, r.stderr || r.stdout)
  return r.stdout
}

describe('webgl audio generate', () => {
  it('sfx generate is a no-op the second time', () => {
    generate('generate-webgl-sfx-assets.mjs')
    const sfx = readFileSync(join(ROOT, 'src/lib/presets/webgl-shared/sfxAssets.js'), 'utf8')
    const sfxAgain = generate('generate-webgl-sfx-assets.mjs')
    assert.match(sfxAgain, /Unchanged /)
    assert.equal(
      readFileSync(join(ROOT, 'src/lib/presets/webgl-shared/sfxAssets.js'), 'utf8'),
      sfx,
    )

  })
})
