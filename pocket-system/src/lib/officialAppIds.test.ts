import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  OFFICIAL_APP_ID_RENAME,
  officialAppIdLookup,
  rewriteLightAppStorageKey,
  rewriteLoadedOfficialApp,
  rewriteOfficialAppId,
  rewriteOfficialPackageKey,
} from './officialAppIds.ts'

describe('officialAppIds', () => {
  it('rewrites home and ledger ids one-way from leftover generations', () => {
    assert.equal(rewriteOfficialAppId('pocket-home-v2'), 'sepzok-home-v2')
    assert.equal(rewriteOfficialAppId('zaoget-home-v2'), 'sepzok-home-v2')
    assert.equal(rewriteOfficialAppId('sepzap-home-v2'), 'sepzok-home-v2')
    assert.equal(rewriteOfficialAppId('suyzoy-home-v2'), 'sepzok-home-v2')
    assert.equal(rewriteOfficialAppId('sepzok-home-v2'), 'sepzok-home-v2')
    assert.equal(rewriteOfficialAppId('pocket-ledger'), 'sepzok-ledger')
    assert.equal(rewriteOfficialAppId('sepzok-ledger'), 'sepzok-ledger')
    assert.equal(rewriteOfficialAppId('user-note'), 'user-note')
  })

  it('keeps leftover generations of mapping keys', () => {
    assert.equal(OFFICIAL_APP_ID_RENAME['pocket-home-v2'], 'sepzok-home-v2')
    assert.equal(OFFICIAL_APP_ID_RENAME['zaoget-home-v2'], 'sepzok-home-v2')
    assert.equal(OFFICIAL_APP_ID_RENAME['sepzap-home-v2'], 'sepzok-home-v2')
    assert.equal(OFFICIAL_APP_ID_RENAME['suyzoy-home-v2'], 'sepzok-home-v2')
  })

  it('looks up current then leftover disk ids', () => {
    assert.deepEqual(officialAppIdLookup('pocket-home-v2').sort(), [
      'pocket-home-v2',
      'sepzap-home-v2',
      'sepzod-home-v2',
      'sepzok-home-v2',
      'suyzoy-home-v2',
      'zaoget-home-v2',
    ])
    assert.deepEqual(officialAppIdLookup('sepzok-ledger').sort(), [
      'pocket-ledger',
      'sepzap-ledger',
      'sepzod-ledger',
      'sepzok-ledger',
      'suyzoy-ledger',
    ])
    assert.deepEqual(officialAppIdLookup('sepzok-home-v2').sort(), [
      'pocket-home-v2',
      'sepzap-home-v2',
      'sepzod-home-v2',
      'sepzok-home-v2',
      'suyzoy-home-v2',
      'zaoget-home-v2',
    ])
  })

  it('rewrites official packageKeys and storage prefixes', () => {
    assert.equal(
      rewriteOfficialPackageKey('pocket.weixin-chat'),
      'sepzok.weixin-chat',
    )
    assert.equal(
      rewriteOfficialPackageKey('zaoget.weixin-chat'),
      'sepzok.weixin-chat',
    )
    assert.equal(
      rewriteOfficialPackageKey('suyzoy.weixin-chat'),
      'sepzok.weixin-chat',
    )
    assert.equal(
      rewriteLightAppStorageKey('pocket-ledger-rows'),
      'sepzok-ledger-rows',
    )
    assert.equal(
      rewriteLightAppStorageKey('sepzok-ledger-rows'),
      'sepzok-ledger-rows',
    )
    assert.equal(
      rewriteLightAppStorageKey('suyzoy-ledger-rows'),
      'sepzok-ledger-rows',
    )
    assert.equal(
      rewriteLightAppStorageKey('pocket-demo-ai-chat-draft'),
      'sepzok-demo-ai-chat-draft',
    )
    assert.equal(
      rewriteLoadedOfficialApp({
        id: 'pocket-home-v1',
        packageKey: 'pocket.today-workbench',
      }).id,
      'sepzok-home-v1',
    )
    assert.equal(
      rewriteLoadedOfficialApp({
        id: 'pocket-home-v1',
        packageKey: 'pocket.today-workbench',
      }).packageKey,
      'sepzok.today-workbench',
    )
  })
})
