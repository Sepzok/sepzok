import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import {
  mineLanPairFlag,
  mineLoginMode,
  parseLanPairPoll,
  parseLanPairStart,
} from './mineLanPair.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..')

describe('mine lan pair client', () => {
  it('uses pair only when the server says lanPair is true', () => {
    assert.equal(mineLoginMode(true), 'pair')
    assert.equal(mineLoginMode(false), 'password')
    assert.equal(mineLanPairFlag({ lanPair: true }), true)
    assert.equal(mineLanPairFlag({}), false)
    assert.equal(mineLanPairFlag({ lanPair: 'true' }), false)
  })

  it('accepts a session body and rejects a poll without a durable refresh', () => {
    const start = parseLanPairStart({
      offerId: 'a'.repeat(32),
      code: '482019',
      expiresAt: 10,
    })
    assert.equal(start?.code, '482019')
    assert.equal(parseLanPairStart({ offerId: 'short', code: '482019', expiresAt: 1 }), null)
    const pending = parseLanPairPoll({ status: 'pending', code: '482019', expiresAt: 10 })
    assert.equal(pending?.status, 'pending')
    const accepted = parseLanPairPoll({
      token: 't'.repeat(40),
      refreshToken: 'r'.repeat(40),
      user: { email: 'owner@example.com' },
    })
    assert.equal(accepted?.status, 'accepted')
    assert.equal(
      parseLanPairPoll({ token: 't'.repeat(40), refreshToken: 'short', user: {} }),
      null,
    )
  })

  it('shows the pairing code on LAN and keeps the password form for a public service', () => {
    const page = readFileSync(
      join(root, 'src/components/online-settings/OnlineAccountPage.tsx'),
      'utf8',
    )
    assert.match(page, /selfhostLogin === 'pair'/)
    assert.match(page, /selfhostLogin === 'password'/)
    assert.match(page, /setSelfhostLogin\('error'\)/)
  })
})
