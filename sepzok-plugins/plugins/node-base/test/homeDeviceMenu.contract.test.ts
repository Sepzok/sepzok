import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const menu = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../web/components/HomeDeviceMenu.tsx'),
  'utf8',
)

describe('home device menu', () => {
  it('dock seat is an icon button, not a text label', () => {
    assert.match(menu, /placement === 'dock'/)
    assert.match(menu, /launcher-dock-slot home-device-menu-trigger/)
    const trigger = menu.match(
      /placement === 'dock'[\s\S]*?data-testid="home-device-menu-trigger"[\s\S]*?<\/button>/,
    )?.[0]
    assert.ok(trigger)
    assert.match(trigger, /aria-label=\{menuLabel\}/)
    assert.match(trigger, /AppIconBadge/)
    assert.doesNotMatch(trigger, />\s*\{t\('chrome\.home\.deviceMenu'\)\}/)
  })

  it('toolbar trigger is a stroke icon with the current name', () => {
    assert.match(menu, /home-device-menu--toolbar/)
    const toolbar = menu.match(
      /host-home-info-device-btn home-device-menu-trigger[\s\S]*?<\/button>/,
    )?.[0]
    assert.ok(toolbar)
    assert.match(toolbar, /DevicesIcon/)
    assert.match(toolbar, /host-home-info-device-name/)
    assert.match(toolbar, /current\?\.name/)
    assert.doesNotMatch(toolbar, /deviceKind/)
    assert.doesNotMatch(toolbar, /AppIconBadge/)
  })

  it('uses the shared device row', () => {
    assert.match(menu, /DeviceRosterRow/)
  })
})
