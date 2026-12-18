import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'
import { fetchPackageFromSource } from './exportImport.ts'
import { setLocaleForTests } from './i18n/runtime.ts'
import {
  assertUserPackageImportUrlAllowed,
  formatUserImportResultMessage,
  formatUserImportSuccessMessage,
  isAllowedSameOriginPackagePath,
  isRemotePackageImportAllowed,
  linkInstallForbiddenMessage,
} from './packageImportPolicy.ts'

before(() => {
  setLocaleForTests('zh-CN')
})

describe('packageImportPolicy — link install banned', () => {
  it('forbids remote package import flag', () => {
    assert.equal(isRemotePackageImportAllowed(), false)
  })

  it('assertUserPackageImportUrlAllowed always throws', () => {
    assert.throws(
      () =>
        assertUserPackageImportUrlAllowed(
          'https://app.pocket.local/packages/a.sepzok.json',
          'https://app.pocket.local',
        ),
      (err: unknown) =>
        err instanceof Error && err.message.includes('不支持通过链接安装应用'),
    )
  })

  it('fetchPackageFromSource always throws', async () => {
    const expected = linkInstallForbiddenMessage()
    await assert.rejects(
      () => fetchPackageFromSource('zhuanchang'),
      (err: unknown) => err instanceof Error && err.message === expected,
    )
  })

  it('formats unverified success copy', () => {
    assert.match(formatUserImportSuccessMessage('转场'), /未验证来源/)
  })

  it('formats already-current copy without protocol talk', () => {
    assert.equal(formatUserImportResultMessage('手帐', 'version_stale'), '「手帐」已是较新版本')
    assert.match(formatUserImportResultMessage('手帐'), /未验证来源/)
  })

  it('allows same-origin sample packs and skins', () => {
    assert.equal(
      isAllowedSameOriginPackagePath('/packages/demo-alert.sepzok.json'),
      true,
    )
    assert.equal(
      isAllowedSameOriginPackagePath(
        '/packages/reference-skin.sepzok-skin.json',
      ),
      true,
    )
    assert.equal(
      isAllowedSameOriginPackagePath(
        '/packages/example-seed.sepzok-mascot.json',
      ),
      false,
    )
    assert.equal(isAllowedSameOriginPackagePath('/evil.sepzok-skin.json'), false)
    assert.equal(
      isAllowedSameOriginPackagePath('/packages/note.txt'),
      false,
    )
  })
})
