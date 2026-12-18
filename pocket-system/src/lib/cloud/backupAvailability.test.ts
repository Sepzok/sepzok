import assert from 'node:assert/strict'
import { it } from 'node:test'
import { supportsCloudBackup } from './backupAvailability.ts'
import { officialSettingsPageBlocked } from './officialNetworkGate.ts'
import { helpArticleVisible } from '../help/catalog.ts'

it('only enables cloud backups for the mainland service outside personal web', () => {
  assert.equal(supportsCloudBackup('cn', false), true)
  for (const region of ['global', undefined, '', 'unknown']) {
    assert.equal(supportsCloudBackup(region, false), false)
  }
  assert.equal(supportsCloudBackup('cn', true), false)
})

it('without a supported region blocks backup links and help but keeps local data', () => {
  assert.equal(officialSettingsPageBlocked('online-app-backup', true), true)
  assert.equal(officialSettingsPageBlocked('local-data', true), false)
  assert.equal(helpArticleVisible('account-backup'), false)
  assert.equal(helpArticleVisible('account-login'), true)
})
