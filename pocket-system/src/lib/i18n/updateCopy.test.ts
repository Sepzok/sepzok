import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { settingsEn } from './locales/en/settings.ts'
import { settingsZh } from './locales/zh-CN/settings.ts'

const userFacingUpdateKeys = [
  'settings.update.remote',
  'settings.update.msg.updateAvailable',
  'settings.update.msg.updateAvailableForce',
  'settings.update.msg.updateRequired',
  'settings.update.msg.updateRevoked',
  'settings.update.msg.upToDate',
  'settings.update.currentVersion',
] as const

describe('app update copy shows one version name', () => {
  it('does not put the internal versionCode on user-facing strings', () => {
    for (const locale of [settingsZh, settingsEn]) {
      for (const key of userFacingUpdateKeys) {
        assert.doesNotMatch(locale[key], /\{code\}/)
        assert.doesNotMatch(locale[key], /versionCode/i)
      }
      assert.match(locale['settings.update.remote'], /\{name\}/)
      assert.match(locale['settings.update.msg.updateAvailable'], /\{name\}/)
    }
  })
})
