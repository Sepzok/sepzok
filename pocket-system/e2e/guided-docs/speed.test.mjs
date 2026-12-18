import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { PRESETS, parseMode, parseSlowMoOverride, resolveLaunch } = require('./speed.js')

describe('e2e speed', () => {
  it('exposes complete fast and slow presets', () => {
    assert.deepEqual(PRESETS.fast, {
      mode: 'fast',
      headless: true,
      slowMo: 0,
      channel: 'chrome',
    })
    assert.deepEqual(PRESETS.slow, {
      mode: 'slow',
      headless: false,
      slowMo: 350,
      channel: 'chrome',
    })
  })

  it('throws on unknown mode instead of defaulting to fast', () => {
    assert.throws(() => parseMode('headed'), /fast\|slow/)
    assert.throws(() => resolveLaunch({ mode: 'nope' }), /fast\|slow/)
  })

  it('POCKET_E2E_SLOWMO only changes interval', () => {
    const launch = resolveLaunch({ mode: 'slow', slowMo: '80' })
    assert.equal(launch.headless, false)
    assert.equal(launch.slowMo, 80)
    assert.equal(launch.channel, 'chrome')
  })

  it('throws on non-numeric slowMo', () => {
    assert.throws(() => parseSlowMoOverride('fast'), /non-negative/)
  })
})
