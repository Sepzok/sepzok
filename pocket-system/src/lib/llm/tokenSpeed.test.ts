import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'
import { setLocaleForTests } from '../i18n/runtime.ts'
import {
  LIVE_WINDOW_MS,
  MIN_COMPLETION_MS,
  formatTokenSpeed,
  liveTokensPerSecond,
  measureOnDeviceUsage,
  tokensPerSecond,
} from './tokenSpeed.ts'

before(() => {
  setLocaleForTests('zh-CN')
})

describe('tokensPerSecond', () => {
  it('returns null when duration is too short or tokens missing', () => {
    assert.equal(tokensPerSecond(null), null)
    assert.equal(
      tokensPerSecond({
        promptTokens: 0,
        completionTokens: 20,
        totalTokens: 20,
        completionMs: MIN_COMPLETION_MS - 1,
      }),
      null,
    )
    assert.equal(
      tokensPerSecond({
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        completionMs: 1000,
      }),
      null,
    )
  })

  it('divides completion tokens by seconds', () => {
    assert.equal(
      tokensPerSecond({
        promptTokens: 0,
        completionTokens: 24,
        totalTokens: 24,
        completionMs: 2000,
      }),
      12,
    )
  })
})

describe('formatTokenSpeed', () => {
  it('formats integer and one-decimal rates', () => {
    assert.equal(formatTokenSpeed(12), '12 词元/秒')
    assert.equal(formatTokenSpeed(3.25), '3.3 词元/秒')
    assert.equal(formatTokenSpeed(null), null)
  })
})

describe('liveTokensPerSecond', () => {
  it('needs two samples spanning MIN_COMPLETION_MS', () => {
    const now = 10_000
    assert.equal(liveTokensPerSecond([now - 10], now), null)
    assert.equal(
      liveTokensPerSecond([now - (MIN_COMPLETION_MS - 1), now], now),
      null,
    )
    assert.equal(liveTokensPerSecond([now - 1000, now], now), 2)
  })

  it('drops stamps outside the live window', () => {
    const now = 20_000
    const old = now - LIVE_WINDOW_MS - 100
    assert.equal(liveTokensPerSecond([old, old + 10], now), null)
  })
})

describe('measureOnDeviceUsage', () => {
  it('ignores a single full-text callback', () => {
    assert.equal(
      measureOnDeviceUsage({
        tokenCount: 1,
        firstTokenAt: 100,
        lastTokenAt: 800,
      }),
      null,
    )
  })

  it('uses first-to-last token when streamed', () => {
    assert.deepEqual(
      measureOnDeviceUsage({
        tokenCount: 10,
        firstTokenAt: 100,
        lastTokenAt: 1100,
      }),
      { completionTokens: 10, completionMs: 1000 },
    )
  })

  it('hides speed when all tokens share one timestamp', () => {
    assert.equal(
      measureOnDeviceUsage({
        tokenCount: 8,
        firstTokenAt: 50,
        lastTokenAt: 50,
      }),
      null,
    )
  })
})
