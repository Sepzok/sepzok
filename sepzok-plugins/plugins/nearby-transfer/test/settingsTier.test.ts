import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const panel = readFileSync(
  new URL('../web/NearbyTransferPanel.tsx', import.meta.url),
  'utf8',
)

describe('nearby transfer settings tiers', () => {
  it('keeps the send warning on the titled group and does not use field-hint', () => {
    assert.doesNotMatch(panel, /settings-page-intro|settings-intro-with-hint|<SettingsHint\b|field-hint/)
    assert.match(panel, /title=\{t\('settings\.nearby\.send'\)\}/)
    assert.match(panel, /settings\.nearby\.hintDev/)
    assert.match(panel, /settings\.nearby\.unverifiedHint/)
    assert.match(panel, /settings\.nearby\.receive\.hint/)
    assert.match(panel, /footer=\{[\s\S]*settings\.nearby\.peers\.empty/)
    assert.doesNotMatch(panel, /hint=\{peers\.length === 0 \? t\('settings\.nearby\.peers\.empty'\)/)
  })
})
