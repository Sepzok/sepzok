import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const authMethods = readFileSync(
  new URL('./authMethods.ts', import.meta.url),
  'utf8',
)

describe('auth methods client', () => {
  it('fetches /v1/auth/methods with short cache', () => {
    assert.match(authMethods, /\/v1\/auth\/methods/)
    assert.match(authMethods, /createReadMemo/)
    assert.match(authMethods, /CLIENT_PLATFORM_READ_CACHE_MS/)
  })

  it('falls back to SMS on 404 only when the build lacks carrier login', () => {
    assert.match(authMethods, /const fusionBuild = FUSION_CARRIER_LOGIN_BUILD/)
    assert.match(
      authMethods,
      /res\.status === 404[\s\S]*fusionBuild \? methodsLoadFailed\(\) : legacyPhoneMethodFallback\(\)/,
    )
    assert.match(authMethods, /getCloudProvider\(\) === 'supabase'/)
    assert.match(authMethods, /method: 'off', source: 'server'/)
  })

  it('parses fusion, sms and off for app vs web channels', () => {
    assert.match(authMethods, /isFusionPhoneMethod\(raw\)/)
    assert.match(
      authMethods,
      /typeof FUSION_CARRIER_LOGIN_BUILD extends true/,
    )
    assert.match(authMethods, /isAndroidShell\(\) \|\| isIosShell\(\)/)
  })
})
