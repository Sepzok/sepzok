import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  assertNoDefaultCloudDiagnosticUrl,
  cloudAppStoreNotImplemented,
  cloudSyncNotImplemented,
  CloudNotConfiguredError,
  formatUnknownError,
  getCloudApiBase,
  isCloudBuild,
  isCloudEnabled,
  listOfficialApps,
  requireCloud,
} from './index.ts'

describe('cloud stub (local / OSS build)', () => {
  it('isCloudBuild and isCloudEnabled are false', () => {
    assert.equal(isCloudBuild(), false)
    assert.equal(isCloudEnabled(), false)
    assert.equal(getCloudApiBase(), null)
  })

  it('requireCloud always throws', () => {
    assert.throws(
      () => requireCloud('account'),
      (err: unknown) =>
        err instanceof CloudNotConfiguredError && err.feature === 'account',
    )
  })

  it('allows empty or user webhook hosts', () => {
    assert.doesNotThrow(() => assertNoDefaultCloudDiagnosticUrl(''))
    assert.doesNotThrow(() =>
      assertNoDefaultCloudDiagnosticUrl('https://hooks.example.com/pocket-diag'),
    )
  })

  it('blocks reserved Sepzok diagnostic hosts', () => {
    assert.throws(
      () =>
        assertNoDefaultCloudDiagnosticUrl(
          'https://diagnostics.pocket.app/v1/ingest',
        ),
      CloudNotConfiguredError,
    )
  })

  it('formatUnknownError never returns [object Object]', () => {
    assert.equal(formatUnknownError({ message: 'bad creds' }), 'bad creds')
    assert.equal(
      formatUnknownError({ error: { message: 'nested fail' } }),
      'nested fail',
    )
    assert.notEqual(formatUnknownError({ foo: 1 }), '[object Object]')
    assert.match(formatUnknownError({ foo: 1 }), /foo/)
    assert.equal(formatUnknownError(null, 'fallback'), 'fallback')
  })

  it('official_apps / agent_constraints / asset_kits / art_media / sync / app_store stay fail-closed in OSS', async () => {
    await assert.rejects(
      () => listOfficialApps(),
      (err: unknown) =>
        err instanceof CloudNotConfiguredError &&
        err.feature === 'official_apps',
    )
    const {
      downloadAgentConstraintPack,
      downloadAssetKitCatalog,
      listArtMedia,
    } = await import('./stub.ts')
    await assert.rejects(
      () => downloadAgentConstraintPack(),
      (err: unknown) =>
        err instanceof CloudNotConfiguredError &&
        err.feature === 'agent_constraints',
    )
    await assert.rejects(
      () => downloadAssetKitCatalog(),
      (err: unknown) =>
        err instanceof CloudNotConfiguredError && err.feature === 'asset_kits',
    )
    await assert.rejects(
      () => listArtMedia(),
      (err: unknown) =>
        err instanceof CloudNotConfiguredError && err.feature === 'art_media',
    )
    await assert.rejects(
      () => cloudSyncNotImplemented(),
      (err: unknown) =>
        err instanceof CloudNotConfiguredError && err.feature === 'sync',
    )
    await assert.rejects(
      () => cloudAppStoreNotImplemented(),
      (err: unknown) =>
        err instanceof CloudNotConfiguredError && err.feature === 'app_store',
    )
    const { fetchSpeechCatalog, cloudSpeechAsr } = await import('./stub.ts')
    await assert.rejects(
      () => fetchSpeechCatalog(),
      (err: unknown) =>
        err instanceof CloudNotConfiguredError && err.feature === 'speech',
    )
    await assert.rejects(
      () => cloudSpeechAsr({ audioBase64: 'QQ==' }),
      (err: unknown) =>
        err instanceof CloudNotConfiguredError && err.feature === 'speech',
    )
  })
})
