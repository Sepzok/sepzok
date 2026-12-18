import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { parseLocale, resolveLocale, toGuidedLocale } = require('./locale.js')

describe('e2e locale', () => {
  it('only accepts zh-CN and en', () => {
    assert.equal(parseLocale('zh-CN'), 'zh-CN')
    assert.equal(parseLocale('en'), 'en')
    assert.throws(() => parseLocale('en-US'), /zh-CN\|en/)
    assert.throws(() => parseLocale('ja'), /zh-CN\|en/)
  })

  it('does not guess from navigator-like values', () => {
    assert.throws(() => resolveLocale({ locale: 'en-GB' }), /zh-CN\|en/)
  })

  it('maps product en to TND en-US', () => {
    assert.equal(toGuidedLocale('en'), 'en-US')
    assert.equal(toGuidedLocale('zh-CN'), 'zh-CN')
  })
})
