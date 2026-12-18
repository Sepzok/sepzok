import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  checkSummarizeRateLimit,
  grantCovers,
  looksLikeSourceDump,
  parseAndValidateSummary,
  recordSummarizeRateHit,
  resetSummarizeRateLimitForTests,
  scrubText,
  type AppAccessGrant,
} from './index.ts'

describe('grantCovers', () => {
  const grant: AppAccessGrant = {
    id: 'agent\x1fapp-b',
    principal: 'agent',
    targetAppId: 'app-b',
    scopes: ['summarize_code'],
    createdAt: 1,
  }

  it('matches agent + target + scope', () => {
    assert.equal(grantCovers([grant], 'app-b', 'summarize_code'), true)
    assert.equal(grantCovers([grant], 'app-a', 'summarize_code'), false)
  })

  it('respects expiry', () => {
    const expired = { ...grant, expiresAt: 10 }
    assert.equal(grantCovers([expired], 'app-b', 'summarize_code', 11), false)
    assert.equal(grantCovers([expired], 'app-b', 'summarize_code', 9), true)
  })

  it('matches invoke independently of summarize_code', () => {
    const invokeOnly: AppAccessGrant = { ...grant, scopes: ['invoke'] }
    assert.equal(grantCovers([invokeOnly], 'app-b', 'invoke'), true)
    assert.equal(grantCovers([invokeOnly], 'app-b', 'summarize_code'), false)
    assert.equal(grantCovers([grant], 'app-b', 'invoke'), false)
  })
})

describe('scrubText', () => {
  it('redacts sk- keys and bearer tokens', () => {
    const out = scrubText('key=sk-abcdefghijklmnop Bearer xyzTOKENVALUE123456')
    assert.match(out, /\[REDACTED\]/)
    assert.doesNotMatch(out, /sk-abcdefghijklmnop/)
  })
})

describe('parseAndValidateSummary', () => {
  it('accepts minimal valid JSON', () => {
    const raw = JSON.stringify({
      purpose: '记事本',
      fileRoles: [{ path: 'index.html', role: '入口' }],
      publicMeta: {},
      uiFlow: '打开即编辑',
      reusablePatterns: ['localStorage 前缀'],
      desensitizationNote: '已脱敏',
    })
    const result = parseAndValidateSummary(raw, {
      targetAppId: 'b',
      name: 'B',
    })
    assert.equal(result.ok, true)
    if (result.ok) {
      assert.equal(result.summary.untrusted_third_party_summary, true)
      assert.equal(result.summary.targetAppId, 'b')
      assert.equal(result.summary.name, 'B')
    }
  })

  it('rejects source-like dumps', () => {
    assert.equal(looksLikeSourceDump('x'.repeat(7000)), true)
    const codey = Array.from({ length: 50 }, () => 'function foo() { const x = 1 }').join(
      '\n',
    )
    const result = parseAndValidateSummary(
      JSON.stringify({
        purpose: 'x',
        uiFlow: codey,
        fileRoles: [],
        reusablePatterns: [],
        desensitizationNote: '',
      }),
      { targetAppId: 'b', name: 'B' },
    )
    assert.equal(result.ok, false)
  })
})

describe('summarize rate limit', () => {
  it('allows then blocks after window fills', () => {
    resetSummarizeRateLimitForTests()
    const t0 = 1_000_000
    for (let i = 0; i < 12; i++) {
      assert.equal(checkSummarizeRateLimit(t0 + i).ok, true)
      recordSummarizeRateHit(t0 + i)
    }
    assert.equal(checkSummarizeRateLimit(t0 + 20).ok, false)
    resetSummarizeRateLimitForTests()
  })
})
