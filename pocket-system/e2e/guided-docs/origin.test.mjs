import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { DEFAULT_ORIGIN, resolveOrigin } = require('./origin.js')

describe('e2e origin', () => {
  it('defaults to loopback 5173', () => {
    assert.equal(resolveOrigin({ origin: '' }), DEFAULT_ORIGIN)
  })

  it('throws instead of guessing a port', () => {
    assert.throws(() => resolveOrigin({ origin: 'localhost:5173' }), /absolute URL/)
    assert.throws(() => resolveOrigin({ origin: 'ftp://127.0.0.1' }), /absolute URL|http\(s\)/)
  })
})
