import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { installChannelSlot } from '../capability/query.ts'
import { publicLegalUrl, publicSiteHomeUrl, publicSiteOrigin } from './publicSite.ts'

afterEach(() => {
  installChannelSlot(null)
})

describe('publicSite', () => {
  it('builds legal URLs from the channel config', () => {
    installChannelSlot({
      config: {
        publicSiteOrigin: 'https://example.com',
        legalPaths: {
          'privacy-policy': '/legal/privacy',
          'close-account': '/account-delete.html',
        },
      },
    })
    assert.equal(publicSiteOrigin(), 'https://example.com')
    assert.equal(publicSiteHomeUrl(), 'https://example.com/')
    assert.equal(publicLegalUrl('privacy-policy'), 'https://example.com/legal/privacy')
    assert.equal(publicLegalUrl('close-account'), 'https://example.com/account-delete.html')
    assert.equal(publicLegalUrl('privacy-rights'), '')
  })
})
