import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { newId } from './id.ts'

const originalCrypto = globalThis.crypto

afterEach(() => {
  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    value: originalCrypto,
  })
})

describe('newId', () => {
  it('uses crypto.randomUUID when available', () => {
    Object.defineProperty(globalThis, 'crypto', {
      configurable: true,
      value: {
        randomUUID() {
          return '11111111-2222-4333-8444-555555555555'
        },
      },
    })
    assert.equal(newId(), '11111111-2222-4333-8444-555555555555')
  })

  it('falls back when randomUUID is missing', () => {
    Object.defineProperty(globalThis, 'crypto', {
      configurable: true,
      value: {},
    })
    const id = newId('app')
    assert.match(id, /^app-[a-z0-9]+-[a-z0-9]+$/)
  })

  it('falls back when crypto is undefined', () => {
    Object.defineProperty(globalThis, 'crypto', {
      configurable: true,
      value: undefined,
    })
    const id = newId()
    assert.match(id, /^id-[a-z0-9]+-[a-z0-9]+$/)
  })
})
