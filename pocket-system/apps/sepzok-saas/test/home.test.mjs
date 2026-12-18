import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import {
  assertSaasHomeAllowed,
  isUnderDeskData,
  resolveDeskDataRoot,
  resolveSaasHome,
} from '../lib/home.mjs'

describe('sepzok-saas home', () => {
  it('default home is sepzok-saas not sepzok-data', () => {
    const home = '/Users/demo'
    const saas = resolveSaasHome({}, home, 'darwin')
    const desk = resolveDeskDataRoot({}, home)
    assert.equal(saas, join(home, 'Library/Application Support/sepzok-saas'))
    assert.equal(desk, join(home, 'Library/Application Support/sepzok-data'))
    assert.notEqual(saas, desk)
  })

  it('rejects desk root and services under desk', () => {
    const home = '/Users/demo'
    const desk = resolveDeskDataRoot({}, home)
    assert.equal(isUnderDeskData(desk, desk), true)
    assert.equal(isUnderDeskData(join(desk, 'services/a'), desk), true)
    const bad = assertSaasHomeAllowed(desk, {}, home)
    assert.equal(bad.ok, false)
    const badChild = assertSaasHomeAllowed(join(desk, 'services'), {}, home)
    assert.equal(badChild.ok, false)
  })

  it('fails when SEPZOK_DATA_DIR is Application Support container', () => {
    const home = '/Users/demo'
    const saas = resolveSaasHome({}, home, 'darwin')
    const bad = assertSaasHomeAllowed(saas, {
      SEPZOK_DATA_DIR: join(home, 'Library/Application Support'),
    }, home)
    assert.equal(bad.ok, false)
    assert.match(bad.error, /Application Support/)
  })

  it('allows temp saas home', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sepzok-saas-home-'))
    try {
      const ok = assertSaasHomeAllowed(dir, { SEPZOK_DATA_DIR: join(tmpdir(), 'desk-data') })
      assert.equal(ok.ok, true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('SEPZOK_SAAS_HOME override wins', () => {
    const p = resolveSaasHome(
      { SEPZOK_SAAS_HOME: '/tmp/custom-saas' },
      '/Users/demo',
      'darwin',
    )
    assert.equal(p, '/tmp/custom-saas')
  })
})
