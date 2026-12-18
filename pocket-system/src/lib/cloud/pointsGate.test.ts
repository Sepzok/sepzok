import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  POINTS_LOW_THRESHOLD,
  derivePointsGate,
  notifyPointsGate,
  readPointsGate,
  subscribePointsGate,
} from './pointsGate.ts'
import { CREATE_ROUND_RISK_TOKENS } from '../studio/createQuotaRisk.ts'

const pointsGateSrc = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'pointsGate.ts'),
  'utf8',
)
describe('derivePointsGate', () => {
  const lastSpend = 120_000

  it('reuses CREATE_ROUND_RISK_TOKENS as low threshold', () => {
    assert.equal(POINTS_LOW_THRESHOLD, CREATE_ROUND_RISK_TOKENS)
  })

  it('loggedOut with local model does not block', () => {
    const snap = derivePointsGate({
      loggedIn: false,
      remaining: null,
      lastSpend,
      localReady: true,
      surface: 'create',
    })
    assert.equal(snap.state, 'loggedOut')
    assert.equal(snap.action, 'none')
    assert.equal(snap.localReady, true)
  })

  it('loggedOut without local offers download only when on-device LLM is available', () => {
    assert.match(pointsGateSrc, /canUseOnDeviceLlm\(\)/)
    assert.doesNotMatch(pointsGateSrc, /canUseOnDeviceSetup/)
    const withLocal = derivePointsGate({
      loggedIn: false,
      remaining: null,
      lastSpend: null,
      localReady: false,
      surface: 'chat',
      offerLocalDownload: true,
    })
    assert.equal(withLocal.state, 'loggedOut')
    assert.equal(withLocal.action, 'downloadLocalModel')

    const mainlandOff = derivePointsGate({
      loggedIn: false,
      remaining: null,
      lastSpend: null,
      localReady: false,
      surface: 'chat',
      offerLocalDownload: false,
    })
    assert.equal(mainlandOff.state, 'loggedOut')
    assert.equal(mainlandOff.action, 'login')
  })

  it('unknown never blocks', () => {
    const snap = derivePointsGate({
      loggedIn: true,
      remaining: null,
      lastSpend,
      localReady: false,
      surface: 'create',
    })
    assert.equal(snap.state, 'unknown')
    assert.equal(snap.action, 'none')
  })

  it('exhausted routes to getPoints', () => {
    const snap = derivePointsGate({
      loggedIn: true,
      remaining: 0,
      lastSpend,
      localReady: false,
      surface: 'create',
    })
    assert.equal(snap.state, 'exhausted')
    assert.equal(snap.action, 'getPoints')
  })

  it('low applies only on create surface', () => {
    const remaining = POINTS_LOW_THRESHOLD - 1
    const low = derivePointsGate({
      loggedIn: true,
      remaining,
      lastSpend,
      localReady: true,
      surface: 'create',
    })
    assert.equal(low.state, 'low')
    assert.equal(low.action, 'getPoints')

    const chat = derivePointsGate({
      loggedIn: true,
      remaining,
      lastSpend,
      localReady: true,
      surface: 'chat',
    })
    assert.equal(chat.state, 'ok')
    assert.equal(chat.action, 'none')
  })

  it('ok when remaining is at or above threshold', () => {
    const snap = derivePointsGate({
      loggedIn: true,
      remaining: POINTS_LOW_THRESHOLD,
      lastSpend,
      localReady: false,
      surface: 'create',
    })
    assert.equal(snap.state, 'ok')
    assert.equal(snap.action, 'none')
  })
})


describe('subscribePointsGate', () => {
  it('notifies listeners and keeps readPointsGate stable when unchanged', () => {
    let calls = 0
    const unsub = subscribePointsGate(() => {
      calls += 1
    })
    const a = readPointsGate('chat')
    const b = readPointsGate('chat')
    assert.equal(a, b)
    notifyPointsGate()
    assert.equal(calls, 1)
    const c = readPointsGate('chat')
    assert.deepEqual(c, b)
    unsub()
    notifyPointsGate()
    assert.equal(calls, 1)
  })
})