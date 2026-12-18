import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  formatQuotaResetDate,
  formatTokenCount,
  formatTokenQuota,
} from './formatTokenCount.ts'

describe('formatTokenCount', () => {
  it('keeps small counts as integers', () => {
    assert.equal(formatTokenCount(0), '0')
    assert.equal(formatTokenCount(500), '500')
    assert.equal(formatTokenCount(999), '999')
  })

  it('uses K / M / B', () => {
    assert.equal(formatTokenCount(1_000), '1K')
    assert.equal(formatTokenCount(12_000), '12K')
    assert.equal(formatTokenCount(1_500), '1.5K')
    assert.equal(formatTokenCount(1_000_000), '1M')
    assert.equal(formatTokenCount(1_200_000), '1.2M')
    assert.equal(formatTokenCount(12_000_000), '12M')
    assert.equal(formatTokenCount(1_000_000_000), '1B')
    assert.equal(formatTokenCount(2_500_000_000), '2.5B')
    assert.equal(formatTokenCount(15_000_000_000), '15B')
  })

  it('carries rounding overflow to the next unit', () => {
    assert.equal(formatTokenCount(999_499), '999K')
    assert.equal(formatTokenCount(999_500), '1M')
    assert.equal(formatTokenCount(999_999), '1M')
    assert.equal(formatTokenCount(999_499_999), '999M')
    assert.equal(formatTokenCount(999_500_000), '1B')
  })

  it('marks non-finite as unknown', () => {
    assert.equal(formatTokenCount(Number.NaN), '?')
    assert.equal(formatTokenCount(Number.POSITIVE_INFINITY), '?')
  })
})

describe('formatTokenQuota', () => {
  it('joins used and limit', () => {
    assert.equal(formatTokenQuota(1_200, 3_000_000), '1.2K / 3M')
  })
})

describe('formatQuotaResetDate', () => {
  it('returns a locale date for a valid instant and a dash otherwise', () => {
    assert.notEqual(formatQuotaResetDate(Date.UTC(2026, 8, 1)), '—')
    assert.equal(formatQuotaResetDate(0), '—')
    assert.equal(formatQuotaResetDate(undefined), '—')
  })
})
