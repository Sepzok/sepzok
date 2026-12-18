import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { OFFICIAL_CLOUD_SETTING_LINKS } from './officialCloudSettings.ts'

describe('OFFICIAL_CLOUD_SETTING_LINKS', () => {
  it('contributes no links when the shelf plugin is absent', () => {
    assert.deepEqual(OFFICIAL_CLOUD_SETTING_LINKS, [])
  })
})
