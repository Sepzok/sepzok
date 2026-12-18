import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { PocketApp } from '../../types.ts'
import { appsListSame } from './appsListChange.ts'

const app = (over: Record<string, unknown> = {}) =>
  ({ id: 'a1', name: '记账', updatedAt: 1, files: { 'index.html': 'x' }, ...over }) as unknown as PocketApp

describe('appsListSame', () => {
  it('treats a reload that only differs in file bodies as the same', () => {
    assert.equal(appsListSame([app()], [app({ files: { 'index.html': 'y' } })]), true)
  })

  it('reports a rename, a new app and a removed app', () => {
    assert.equal(appsListSame([app()], [app({ name: '日记' })]), false)
    assert.equal(appsListSame([app()], [app(), app({ id: 'a2' })]), false)
    assert.equal(appsListSame([app(), app({ id: 'a2' })], [app()]), false)
  })

  it('reports an icon change', () => {
    const a = app({ icon: { kind: 'catalog', id: 'x' } })
    const b = app({ icon: { kind: 'catalog', id: 'y' } })
    assert.equal(appsListSame([a], [b]), false)
  })

  it('compares against live state, so a local edit is overwritten by the reload', () => {
    const optimistic = app({ name: '临时' })
    assert.equal(appsListSame([optimistic], [app()]), false)
  })
})
