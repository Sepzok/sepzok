import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { asAccount, isSessionIdentityRead, parseQuotaBonus } from './api-client.ts'

const BONUS = { reward: 0, purchased: 0, nextExpiryAt: null }

describe('asAccount', () => {
  it('keeps quotaPeriodEnd when the payload includes it', () => {
    const account = asAccount({
      id: 'u1',
      email: 'a@b.c',
      plan: 'free',
      quotaLimit: 80,
      quotaUsed: 10,
      quotaRemaining: 70,
      quotaPeriodEnd: 1_777_766_400_000,
      quotaBonus: BONUS,
      hasDiagnosticConsent: false,
    })
    assert.equal(account.quotaPeriodEnd, 1_777_766_400_000)
    assert.equal(account.quotaRemaining, 70)
  })

  it('keeps phone and displayName from the payload', () => {
    const account = asAccount({
      id: 'u1',
      email: 'p13600136001@phone.local',
      phone: '+8613600136001',
      displayName: '阿饼',
      plan: 'free',
      quotaLimit: 80,
      quotaUsed: 10,
      quotaRemaining: 70,
      quotaBonus: BONUS,
      hasDiagnosticConsent: false,
    })
    assert.equal(account.phone, '+8613600136001')
    assert.equal(account.displayName, '阿饼')
  })

  it('omits quotaPeriodEnd when missing', () => {
    const account = asAccount({
      id: 'u1',
      email: 'a@b.c',
      plan: 'free',
      quotaLimit: 80,
      quotaUsed: 10,
      quotaRemaining: 70,
      quotaBonus: BONUS,
      hasDiagnosticConsent: false,
    })
    assert.equal(account.quotaPeriodEnd, undefined)
    assert.equal(account.trialEndsAt, null)
  })

  it('keeps a trial charge time and treats a missing one as none', () => {
    const withEnd = asAccount({
      id: 'u1',
      email: 'a@b.c',
      plan: 'pro',
      quotaLimit: 80,
      quotaUsed: 10,
      quotaRemaining: 70,
      quotaBonus: BONUS,
      hasDiagnosticConsent: false,
      trialEndsAt: 1_777_766_400_000,
    })
    assert.equal(withEnd.trialEndsAt, 1_777_766_400_000)
  })
})

describe('asAccount quotaBonus', () => {
  const base = {
    id: 'u1',
    email: 'a@b.c',
    plan: 'free',
    quotaLimit: 80,
    quotaUsed: 10,
    quotaRemaining: 70,
    hasDiagnosticConsent: false,
  }

  it('maps reward, purchased and nextExpiryAt', () => {
    const a = asAccount({
      ...base,
      quotaBonus: { reward: 300, purchased: 500, nextExpiryAt: 1_900_000_000_000 },
    })
    assert.deepEqual(a.quotaBonus, { reward: 300, purchased: 500, nextExpiryAt: 1_900_000_000_000 })
  })

  it('throws when quotaBonus is missing instead of filling zeros', () => {
    assert.throws(() => asAccount(base), /quotaBonus/)
  })

  it('throws on a mistyped field', () => {
    assert.throws(
      () => parseQuotaBonus({ reward: '1', purchased: 0, nextExpiryAt: null }),
      /quotaBonus\.reward/,
    )
    assert.throws(
      () => parseQuotaBonus({ reward: 0, purchased: 0 }),
      /nextExpiryAt/,
    )
    assert.throws(() => parseQuotaBonus(null), /quotaBonus/)
  })
})

describe('loadMePayload catalog apply', () => {
  it('projects llmCatalog on every /v1/me, including speech reuse', () => {
    const src = readFileSync(new URL('./api-client.ts', import.meta.url), 'utf8')
    assert.match(
      src,
      /export async function loadMePayload[\s\S]*meMemo\.getOrLoad[\s\S]*await applyMeLlmCatalog\(data\.llmCatalog, revision, checkAccount\)/,
    )
  })
})

describe('isSessionIdentityRead', () => {
  it('is only GET /v1/me on the account feature', () => {
    assert.equal(isSessionIdentityRead('account', '/v1/me'), true)
    assert.equal(isSessionIdentityRead('account', '/v1/me', 'GET'), true)
    assert.equal(isSessionIdentityRead('account', '/v1/me', 'get'), true)
    assert.equal(isSessionIdentityRead('account', '/v1/me', 'PATCH'), false)
    assert.equal(isSessionIdentityRead('account', '/v1/me/llm-preferences'), false)
    assert.equal(isSessionIdentityRead('llm_proxy', '/v1/me'), false)
  })

  it('lets businessApi restore identity without the legal gate', () => {
    const src = readFileSync(new URL('./api-client.ts', import.meta.url), 'utf8')
    assert.match(
      src,
      /isSessionIdentityRead\(feature, path, method\)[\s\S]*requireRoutedCloud[\s\S]*requireCloud/,
    )
    assert.doesNotMatch(
      src,
      /isSessionIdentityRead\([\s\S]*requireCloud\(feature\)[\s\S]*requireRoutedCloud/,
    )
    const identity = src.slice(src.indexOf('isSessionIdentityRead(feature, path, method)'))
    const gated = identity.slice(identity.indexOf('} else if (backendId'))
    assert.match(gated, /await ensureOfficialLegalAccepted\(feature, backendId\)/)
    assert.match(gated, /await ensureOfficialLegalAccepted\(feature\)/)
    assert.doesNotMatch(
      identity.slice(0, identity.indexOf('} else if (backendId')),
      /ensureOfficialLegalAccepted/,
    )
  })

  it('aborts a hung public-config fetch instead of blocking callers', () => {
    const src = readFileSync(new URL('./api-client.ts', import.meta.url), 'utf8')
    const loadAt = src.indexOf('publicAuthMemo.getOrLoad')
    const load = src.slice(loadAt, src.indexOf('if (!res.ok)', loadAt))
    assert.match(load, /AbortSignal\.timeout\(PUBLIC_AUTH_CONFIG_FETCH_MS\)/)
    assert.match(load, /\/v1\/auth\/public-config/)
  })
})
