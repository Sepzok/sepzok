import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  isUpdateAvailable,
  parseAppUpdateManifest,
  validateManifestUrl,
} from './manifest.ts'

describe('validateManifestUrl', () => {
  it('allows empty (disabled)', () => {
    const v = validateManifestUrl('  ')
    assert.equal(v.ok, true)
    if (v.ok) assert.equal(v.url, '')
  })

  it('requires https', () => {
    const v = validateManifestUrl('http://example.com/latest.json')
    assert.equal(v.ok, false)
  })

  it('accepts https absolute URL', () => {
    const v = validateManifestUrl(
      'https://github.com/org/repo/releases/latest/download/latest.json',
    )
    assert.equal(v.ok, true)
    if (v.ok) {
      assert.match(v.url, /^https:\/\//)
    }
  })
})

describe('isUpdateAvailable', () => {
  it('compares versionCode strictly greater', () => {
    assert.equal(isUpdateAvailable(5, 6), true)
    assert.equal(isUpdateAvailable(6, 6), false)
    assert.equal(isUpdateAvailable(7, 6), false)
  })
})

describe('parseAppUpdateManifest', () => {
  const good = {
    versionCode: 6,
    versionName: '1.0.5',
    apkUrl: 'https://example.com/app.apk',
    sha256: 'a'.repeat(64),
    force: false,
    notes: 'fix',
  }

  it('parses valid manifest', () => {
    const r = parseAppUpdateManifest(good)
    assert.equal(r.ok, true)
    if (r.ok) {
      assert.equal(r.manifest.versionCode, 6)
      assert.equal(r.manifest.sha256, 'a'.repeat(64))
    }
  })

  it('rejects http apkUrl', () => {
    const r = parseAppUpdateManifest({
      ...good,
      apkUrl: 'http://example.com/app.apk',
    })
    assert.equal(r.ok, false)
    if (!r.ok) assert.match(r.error, /https/)
  })

  it('rejects bad sha256', () => {
    const r = parseAppUpdateManifest({ ...good, sha256: 'deadbeef' })
    assert.equal(r.ok, false)
    if (!r.ok) assert.match(r.error, /sha256/)
  })

  it('rejects missing versionCode', () => {
    const { versionCode: _v, ...rest } = good
    const r = parseAppUpdateManifest(rest)
    assert.equal(r.ok, false)
  })

  it('leaves rollout, minVersionCode, and revoked unset when absent', () => {
    const r = parseAppUpdateManifest(good)
    assert.equal(r.ok, true)
    if (!r.ok) return
    assert.equal(r.manifest.rollout, undefined)
    assert.equal(r.manifest.minVersionCode, undefined)
    assert.equal(r.manifest.revoked, undefined)
    assert.equal(r.manifest.versionCode, good.versionCode)
    assert.equal(r.manifest.force, false)
  })

  it('reads optional policy fields and rejects values outside the contract', () => {
    const ok = parseAppUpdateManifest({
      ...good,
      rollout: 0,
      minVersionCode: 4,
      revoked: [2, 3],
    })
    assert.equal(ok.ok, true)
    if (ok.ok) {
      assert.equal(ok.manifest.rollout, 0)
      assert.equal(ok.manifest.minVersionCode, 4)
      assert.deepEqual(ok.manifest.revoked, [2, 3])
    }
    assert.equal(parseAppUpdateManifest({ ...good, rollout: 100 }).ok, true)
    assert.equal(parseAppUpdateManifest({ ...good, rollout: 101 }).ok, false)
    assert.equal(parseAppUpdateManifest({ ...good, rollout: -1 }).ok, false)
    assert.equal(parseAppUpdateManifest({ ...good, rollout: 1.5 }).ok, false)
    assert.equal(parseAppUpdateManifest({ ...good, minVersionCode: 0 }).ok, false)
    assert.equal(parseAppUpdateManifest({ ...good, revoked: '5' }).ok, false)
    assert.equal(parseAppUpdateManifest({ ...good, revoked: [0] }).ok, false)
  })
})
