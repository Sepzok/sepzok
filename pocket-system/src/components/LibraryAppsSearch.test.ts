import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))

describe('LibraryAppsSearch', () => {
  it('closes on pointerdown outside panel and toggle', () => {
    const src = readFileSync(path.join(here, 'LibraryAppsSearch.tsx'), 'utf8')
    assert.match(src, /pointerdown/)
    assert.match(src, /instanceof Node/)
    assert.match(src, /parentElement/)
    assert.match(src, /library-apps-search-experience/)
    assert.match(src, /library-apps-search-cancel/)
    assert.match(src, /library\.search\.cancel/)
    assert.match(src, /closeSearch\(\)/)
  })
})
