import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { CloudApiError } from './commercial-core.ts'
import {
  accountCloudUnavailableWhenPublicAuthConfigFetchFails,
  assertAccountCloudGateFromPublicAuthConfig,
} from './auth.ts'
import { t } from '../i18n/runtime.ts'

describe('assertAccountCloudGateFromPublicAuthConfig', () => {
  it('fails closed when public auth config fetch rejects', async () => {
    await assert.rejects(
      () =>
        assertAccountCloudGateFromPublicAuthConfig(async () => {
          throw new Error('network down')
        }),
      (err: unknown) => {
        assert.ok(err instanceof CloudApiError)
        assert.equal(err.status, 403)
        assert.equal(err.code, 'region_unavailable')
        assert.equal(err.message, t('errors.cloud.accountCloudUnavailable'))
        return true
      },
    )
  })

  it('passes when account cloud is available', async () => {
    await assertAccountCloudGateFromPublicAuthConfig(async () => ({
      accountCloudAvailable: true,
    }))
  })

  it('throws region_unavailable when config marks account cloud off', async () => {
    await assert.rejects(
      () =>
        assertAccountCloudGateFromPublicAuthConfig(async () => ({
          accountCloudAvailable: false,
          accountCloudMessage: 'blocked in test',
        })),
      (err: unknown) => {
        assert.ok(err instanceof CloudApiError)
        assert.equal(err.code, 'region_unavailable')
        assert.equal(err.message, 'blocked in test')
        return true
      },
    )
  })

  it('accountCloudUnavailableWhenPublicAuthConfigFetchFails is fail-closed', () => {
    assert.deepEqual(accountCloudUnavailableWhenPublicAuthConfigFetchFails(), {
      accountCloudAvailable: false,
      accountCloudMessage: undefined,
    })
  })
})

describe('account cloud gate in auth.ts', () => {
  it('does not treat a failed public-config fetch as account cloud available', () => {
    const src = readFileSync(new URL('./auth.ts', import.meta.url), 'utf8')
    assert.doesNotMatch(
      src,
      /accountCloudAvailable:\s*true\s+as\s+boolean/,
    )
    assert.match(
      src,
      /assertAccountCloudGateFromPublicAuthConfig[\s\S]*accountCloudUnavailableWhenPublicAuthConfigFetchFails/,
    )
  })

  it('cloudLogin calls the account cloud gate before provider login', () => {
    const src = readFileSync(new URL('./auth.ts', import.meta.url), 'utf8')
    const fn = src.slice(
      src.indexOf('export async function cloudLogin'),
      src.indexOf('export async function cloudLoginWithGoogle'),
    )
    assert.match(fn, /await assertAccountCloudAvailable\(\)/)
    const gateOrder = fn.indexOf('assertAccountCloudAvailable')
    const loginOrder = fn.indexOf('cloudLogin(email')
    assert.ok(gateOrder >= 0 && loginOrder > gateOrder)
  })

  it('register second public-config fetch still refuses when account cloud is off', () => {
    const src = readFileSync(new URL('./auth.ts', import.meta.url), 'utf8')
    for (const name of [
      'export async function cloudRegister(',
      'export async function cloudRegisterWithEmailOtp',
    ]) {
      const start = src.indexOf(name)
      assert.ok(start >= 0, name)
      const chunk = src.slice(start, start + 1200)
      assert.match(chunk, /accountCloudUnavailableWhenPublicAuthConfigFetchFails/)
      assert.match(
        chunk,
        /if \(cfg\.accountCloudAvailable === false\)[\s\S]*region_unavailable/,
      )
    }
  })

  it('cloudFinishOAuthRedirect gates account cloud before provider', () => {
    const src = readFileSync(new URL('./auth.ts', import.meta.url), 'utf8')
    const fn = src.slice(
      src.indexOf('export async function cloudFinishOAuthRedirect'),
      src.indexOf('export async function cloudPhoneLogin'),
    )
    assert.match(fn, /await assertAccountCloudAvailable\(\)/)
    assert.ok(
      fn.indexOf('assertAccountCloudAvailable') <
        fn.indexOf('supabaseProvider.cloudFinishOAuthRedirect'),
    )
  })
})

describe('cloudGetMe', () => {
  it('returns null on 401 without wiping tokens; refresh already decided', () => {
    const src = readFileSync(new URL('./auth.ts', import.meta.url), 'utf8')
    const fn = src.slice(src.indexOf('export async function cloudGetMe'))
    assert.match(fn, /status === 401[\s\S]*return null/)
    assert.doesNotMatch(fn, /setCloudSessionToken\(null/)
    assert.doesNotMatch(fn, /setCloudRefreshToken\(null/)
    assert.doesNotMatch(
      src,
      /export async function cloudGetMe[\s\S]*if \(!isCloudEnabled\(\)/,
    )
  })
})
