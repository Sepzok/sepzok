import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  isE2eBootSurface,
  isE2eLoginSurface,
  parseE2eAuthMode,
  parseE2eLocale,
  parseE2eQuery,
  resolveE2eAuthMode,
} from './e2eQuery.ts'

describe('e2eQuery', () => {
  it('defaults auth to session when pocket-e2e=1', () => {
    const parsed = parseE2eQuery('?pocket-e2e=1')
    assert.equal(parsed.enabled, true)
    assert.equal(resolveE2eAuthMode(parsed), 'session')
  })

  it('throws on illegal auth instead of guessing', () => {
    assert.throws(() => parseE2eAuthMode('skip'), /session\|login\|guest\|live/)
    assert.throws(() => parseE2eQuery('?pocket-e2e-auth=skip'), /session\|login\|guest\|live/)
  })

  it('throws on illegal locale instead of navigator guess', () => {
    assert.throws(() => parseE2eLocale('en-US'), /zh-CN\|en/)
    assert.throws(() => parseE2eQuery('?pocket-e2e-locale=ja'), /zh-CN\|en/)
  })

  it('boot surface is only the DEV dataset', () => {
    assert.equal(isE2eBootSurface(), false)
    const el = { dataset: { pocketE2e: '1' } }
    Object.defineProperty(globalThis, 'document', {
      value: { documentElement: el },
      configurable: true,
    })
    assert.equal(isE2eBootSurface(), true)
    el.dataset.pocketE2e = ''
    assert.equal(isE2eBootSurface(), false)
    Reflect.deleteProperty(globalThis, 'document')
  })

  it('login surface is only the DEV dataset, not a leftover guess', () => {
    assert.equal(isE2eLoginSurface(), false)
    const el = { dataset: { pocketE2eAuth: 'login' } }
    Object.defineProperty(globalThis, 'document', {
      value: { documentElement: el },
      configurable: true,
    })
    assert.equal(isE2eLoginSurface(), true)
    el.dataset.pocketE2eAuth = 'session'
    assert.equal(isE2eLoginSurface(), false)
    Reflect.deleteProperty(globalThis, 'document')
  })

  it('parses login and locale together', () => {
    const parsed = parseE2eQuery(
      '?pocket-e2e=1&pocket-e2e-auth=login&pocket-e2e-locale=en',
    )
    assert.equal(parsed.auth, 'login')
    assert.equal(parsed.locale, 'en')
  })

  it('parses live auth for real-model e2e', () => {
    const parsed = parseE2eQuery('?pocket-e2e=1&pocket-e2e-auth=live')
    assert.equal(parsed.auth, 'live')
    assert.equal(resolveE2eAuthMode(parsed), 'live')
  })
})
