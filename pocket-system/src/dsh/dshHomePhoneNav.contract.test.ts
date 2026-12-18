import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

import { readInUseHomeViewSource } from '../views/home/readInUseHomeViewSource.mjs'

describe('InUseHomeView phone-nav leaves linked volume', () => {
  it('soft-key back and home call saveHomeScope(mine) when not on mine', () => {
    const home = readInUseHomeViewSource()
    assert.match(home, /bindPhoneNav/)
    assert.match(
      home,
      /back\(\) \{[\s\S]*?if \(dismissTopOverlay\(\)\) return true/,
    )
    assert.match(
      home,
      /back\(\) \{[\s\S]*?if \(homeScope !== 'mine'\) \{\s*saveHomeScope\('mine'\)\s*return true\s*\}/,
    )
    assert.match(
      home,
      /home\(\) \{[\s\S]*?if \(dismissTopOverlay\(\)\) return/,
    )
    assert.match(
      home,
      /home\(\) \{[\s\S]*?if \(homeScope !== 'mine'\) saveHomeScope\('mine'\)/,
    )
  })

  it('linked volume keeps HomePagerChrome below the guide body; no cloud volume', () => {
    const home = readInUseHomeViewSource()
    assert.match(
      home,
      /in-use-home--linked[\s\S]*?linked-home-body[\s\S]*?apps-screen-dots--chrome[\s\S]*?\{chrome\}/,
    )
    assert.doesNotMatch(home, /in-use-home--cloud/)
    // Retired cloud-cap live library must not own a mine swipe page.
    assert.doesNotMatch(home, /CloudHomePanel/)
    assert.match(home, /syncCloudCapMineDevices\(\[\]\)/)
    assert.match(home, /mine-home-nodes/)
    assert.match(home, /mineNodeOrigin/)
    assert.doesNotMatch(home, /MinePeersHomeStrip/)
    const chrome = readFileSync(
      join(here, '../components/HomePagerChrome.tsx'),
      'utf8',
    )
    assert.doesNotMatch(chrome, /home-scope-mine/)
    assert.doesNotMatch(chrome, /home-scope-linked/)
    assert.doesNotMatch(chrome, /home-scope-cloud/)
    assert.doesNotMatch(chrome, /deviceMenu/)
  })
})
