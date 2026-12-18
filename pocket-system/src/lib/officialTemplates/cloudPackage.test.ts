import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  cloudTemplateNeedsDownload,
  downloadVerifiedOfficialPackage,
  officialAppOpenFileError,
  requireOfficialPackageSha,
} from './cloudPackage.ts'

describe('cloudPackage', () => {
  it('cloud apps and domains need download; builtin and skins do not', () => {
    assert.equal(
      cloudTemplateNeedsDownload({ source: 'cloud', kind: 'app' }),
      true,
    )
    assert.equal(
      cloudTemplateNeedsDownload({ source: 'cloud', kind: 'domain' }),
      true,
    )
    assert.equal(
      cloudTemplateNeedsDownload({ source: 'builtin', kind: 'app' }),
      false,
    )
    assert.equal(
      cloudTemplateNeedsDownload({ source: 'cloud', kind: 'skin' }),
      false,
    )
  })

  it('refuses official packs with no sha256', () => {
    assert.throws(
      () => requireOfficialPackageSha('abc', '', '', 'pocket-ledger'),
      /sha256|官方应用/,
    )
  })

  it('accepts matching listed sha', () => {
    const sha = 'a'.repeat(64)
    requireOfficialPackageSha(sha, sha, '', 'pocket-ledger')
  })

  it('does not download a retired shelf package', async () => {
    await assert.rejects(
      () => downloadVerifiedOfficialPackage('hello-official'),
      (err: unknown) =>
        err instanceof Error &&
        /打开手里|Open the app file|\.sepzap\.json/i.test(err.message) &&
        !/need-online|须开启线上|officialAppNeedsOnline/i.test(err.message),
    )
    assert.match(officialAppOpenFileError().message, /打开手里|Open the app file|\.sepzap\.json/i)
  })
})
