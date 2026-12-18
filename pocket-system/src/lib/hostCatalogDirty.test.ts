import { readAppSource } from '../../scripts/lib/read-app-source.mjs'
import assert from 'node:assert/strict'
import { describe, it, beforeEach } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  clearHostCatalogDirty,
  consumeHostCatalogDirty,
  markHostCatalogDirty,
  peekHostCatalogDirty,
  resetHostCatalogDirtyForTests,
} from './hostCatalogDirty.ts'

describe('hostCatalogDirty', () => {
  beforeEach(() => {
    resetHostCatalogDirtyForTests()
  })

  it('marks, peeks, and consumes', () => {
    assert.equal(peekHostCatalogDirty(), false)
    markHostCatalogDirty()
    assert.equal(peekHostCatalogDirty(), true)
    assert.equal(consumeHostCatalogDirty(), true)
    assert.equal(peekHostCatalogDirty(), false)
    clearHostCatalogDirty()
    assert.equal(consumeHostCatalogDirty(), false)
  })

  it('goHome skips refresh when launcher leave is clean', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const nav = readFileSync(join(here, '../app/useAppNavigation.ts'), 'utf8')
    assert.match(nav, /isHostLauncherAppView\(leavingView\)/)
    assert.match(nav, /consumeHostCatalogDirty/)
    assert.match(nav, /if \(consumeHostCatalogDirty\(\)\) void refreshApps\(\)/)
  })

  it('refreshApps clears dirty', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const app = readAppSource()
    assert.match(app, /clearHostCatalogDirty/)
  })
})
