import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { assertSiblingNotAClone } from '../vendorWorkspace.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

describe('sepzok-draw vendor', () => {
  it('vendor/sepzok-draw is the only source (in-repo until remote submodule)', () => {
    const vendorDir = path.join(root, 'vendor/sepzok-draw')
    const vendored = path.join(vendorDir, 'src/shell/index.ts')
    assert.equal(existsSync(vendored), true, 'vendor/sepzok-draw missing')
    assertSiblingNotAClone(path.resolve(root, '../sepzok-draw'), vendorDir, 'sepzok-draw')
  })

  it('vite.config does not fall back to sibling ../sepzok-draw', () => {
    const vite = readFileSync(path.join(root, 'vite.config.ts'), 'utf8')
    assert.match(vite, /vendor\/sepzok-draw/)
    assert.match(vite, /return vendored/)
    assert.doesNotMatch(vite, /return path\.resolve\(rootDir, '\.\.\/sepzok-draw'\)/)
  })
})
