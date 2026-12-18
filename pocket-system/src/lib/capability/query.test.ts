import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { enabledBakedCapabilities } from './bakedCapabilities.ts'
import { byokCapabilityOn, capabilityOn, capabilityState } from './query.ts'
import { resolveChannelGuide } from '../firstRun/channelGuideResolver.ts'

describe('native capability declarations', () => {
  it('uses only the enabled IDs from Apple for the first-run guide', () => {
    const g = globalThis as Record<string, unknown>
    const shipping = Object.getOwnPropertyDescriptor(g, '__sepzokShipping')
    const baked = Object.getOwnPropertyDescriptor(g, '__CHANNEL_CAPABILITIES__')
    const guide = (loginAllowed: boolean) => resolveChannelGuide({
      guideSeen: false, playerBoot: false, intlSetupPending: false,
      hasSession: false, hasOwnKey: false, onDeviceReady: false,
      loginAllowed, byokAllowed: byokCapabilityOn(),
    })
    try {
      g.__CHANNEL_CAPABILITIES__ = { 'player.boot': 'on', 'ai.byok': 'on' }
      g.__sepzokShipping = { capabilities: ['ai.byok', 'activity.steps'] }
      assert.equal(guide(false), 'byok')
      assert.equal(guide(true), 'login')
      assert.equal(capabilityOn('activity.steps'), true)
      assert.equal(capabilityOn('player.boot'), false)
      g.__sepzokShipping = { capabilities: ['activity.steps'] }
      assert.equal(guide(false), null)
      assert.equal(guide(true), 'login')
      g.__sepzokShipping = { capabilities: [] }
      assert.equal(guide(false), null)
      assert.equal(guide(true), 'login')
      g.__sepzokShipping = { capabilities: { 'ai.byok': 'stub' } }
      assert.equal(capabilityState('ai.byok'), 'stub')
      assert.equal(guide(false), null)
      assert.equal(guide(true), 'login')
    } finally {
      if (shipping) Object.defineProperty(g, '__sepzokShipping', shipping)
      else delete g.__sepzokShipping
      if (baked) Object.defineProperty(g, '__CHANNEL_CAPABILITIES__', baked)
      else delete g.__CHANNEL_CAPABILITIES__
    }
  })
})

describe('capabilityState against a trimmed baked map', () => {
  it('yields off for an id absent from the baked map', () => {
    const g = globalThis as Record<string, unknown>
    g.__CHANNEL_CAPABILITIES__ = { 'ai.byok': 'on', 'player.boot': 'stub' }
    try {
      assert.equal(capabilityState('activity.steps'), 'off')
      assert.equal(capabilityOn('activity.steps'), false)
      assert.equal(capabilityState('ai.byok'), 'on')
      assert.equal(capabilityOn('ai.byok'), true)
      assert.equal(capabilityState('player.boot'), 'stub')
    } finally {
      delete g.__CHANNEL_CAPABILITIES__
    }
  })

  it('yields off when the baked map is undefined', () => {
    const g = globalThis as Record<string, unknown>
    delete g.__CHANNEL_CAPABILITIES__
    assert.equal(capabilityState('activity.steps'), 'off')
  })
})

describe('enabledBakedCapabilities', () => {
  it('keeps on and stub entries and drops off entries', () => {
    const baked = {
      'activity.steps': 'off',
      'alarm.exact': 'off',
      'ai.byok': 'on',
      'player.boot': 'stub',
    }
    assert.deepEqual(enabledBakedCapabilities(baked), {
      'ai.byok': 'on',
      'player.boot': 'stub',
    })
  })

  it('keeps an already-empty map empty', () => {
    assert.deepEqual(enabledBakedCapabilities({}), {})
  })
})
