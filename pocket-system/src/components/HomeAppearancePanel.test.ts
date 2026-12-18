import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const src = readFileSync(join(here, 'HomeAppearancePanel.tsx'), 'utf8')

describe('HomeAppearancePanel', () => {
  it('keeps theme picker and drops AI / import create paths', () => {
    assert.match(src, /SkinPicker/)
    assert.match(src, /builtinOnly/)
    assert.doesNotMatch(src, /createEmptyUserSkin/)
    assert.doesNotMatch(src, /installSkinPack/)
    assert.doesNotMatch(src, /library\.menu\.newLook/)
    assert.doesNotMatch(src, /library\.menu\.importSkinPack/)
    assert.doesNotMatch(src, /library\.menu\.installSampleLook/)
    assert.doesNotMatch(src, /reference-skin/)
  })
})
