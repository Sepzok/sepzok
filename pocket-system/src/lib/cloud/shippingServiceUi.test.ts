import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { isByokShippingAllowed } from './byokUi.ts'
import { onlineConnectionSettingsVisible } from './shippingServiceUi.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('shippingServiceUi', () => {
  it('shows online connection only when the offline profile remains', () => {
    assert.equal(onlineConnectionSettingsVisible(), isByokShippingAllowed())
  })

  it('wires commercial coerce of selfhost in serviceProfile', () => {
    const src = readFileSync(join(here, 'serviceProfile.ts'), 'utf8')
    assert.match(src, /commercialShippingBuild/)
    assert.match(src, /__POCKET_CLOUD_BUILD__/)
    assert.match(
      src,
      /value === 'selfhost'[\s\S]*commercialShippingBuild\(\) \? 'official' : 'selfhost'/,
    )
  })

  it('hides online-connection when commercial and no BYOK', () => {
    const settings = readFileSync(
      join(here, '../../views/SettingsView.tsx'),
      'utf8',
    )
    const nav = readFileSync(join(here, '../settingsNav.ts'), 'utf8')
    assert.match(settings, /onlineConnectionSettingsVisible/)
    assert.match(nav, /onlineConnectionSettingsVisible/)
    assert.match(
      nav,
      /online-connection[\s\S]*onlineConnectionSettingsVisible\(\)/,
    )
  })
})
