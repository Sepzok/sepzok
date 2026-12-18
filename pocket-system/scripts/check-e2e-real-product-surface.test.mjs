import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import {
  FORBIDDEN,
  checkE2eRealProductSurface,
} from './check-e2e-real-product-surface.mjs'

describe('check-e2e-real-product-surface', () => {
  it('encodes lab / trial denylist', () => {
    assert.ok(FORBIDDEN.some((r) => r.id === 'pocket-saas-lab-query'))
    assert.ok(FORBIDDEN.some((r) => r.id === 'lab-open-control'))
    assert.ok(FORBIDDEN.some((r) => r.id === 'trial-page-title'))
  })

  it('fails a flow that mounts pocket-saas-lab', () => {
    const dir = mkdtempSync(join(tmpdir(), 'e2e-real-surface-'))
    const flowDir = join(dir, 'bad-flow')
    mkdirSync(flowDir)
    writeFileSync(
      join(flowDir, 'index.js'),
      `extra: { 'pocket-saas-lab': '1' }\nawait page.getByTestId('lab-open-mine-menu')\n`,
      'utf8',
    )
    try {
      const r = checkE2eRealProductSurface(dir)
      assert.equal(r.ok, false)
      assert.ok(r.findings?.some((f) => f.id === 'pocket-saas-lab-query'))
      assert.ok(r.findings?.some((f) => f.id === 'lab-open-control'))
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('passes the repo guided-docs flows tree', () => {
    const r = checkE2eRealProductSurface()
    assert.equal(r.ok, true, JSON.stringify(r.findings || [], null, 2))
  })
})
