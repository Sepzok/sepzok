import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
import { readInUseHomeViewSource } from './readInUseHomeViewSource.mjs'

const inUse = readInUseHomeViewSource()

describe('home local device title', () => {
  it('shows 本机 only when the devices tier is present', () => {
    // mineDeviceChrome carries the 本机 title (chrome.home.mineNodeLocal).
    // Without the node (no devices tier) it must be null so the info bar
    // stays tips-only and never renders a local-device facet.
    assert.match(
      inUse,
      /const mineDeviceChrome: LinkedInfoChrome \| null = deviceTierOn\s*\?\s*\{ title: mineNodeLabel[\s\S]*?: null/,
    )
    assert.match(inUse, /title: mineNodeLabel/)
    assert.match(
      inUse,
      /linkedChrome=\{linkedMode \? linkedInfoChrome : mineDeviceChrome\}/,
    )
    // Device menu dock already publishes nothing without the tier; the
    // title facet is the remaining 本机 surface and must follow the same gate.
    assert.match(inUse, /if \(!deviceTierOn\) \{\s*publishHomeDeviceDock\(null\)/)
  })
})
