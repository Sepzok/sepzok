import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readInUseHomeViewSource } from '../views/home/readInUseHomeViewSource.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const info = readFileSync(join(here, 'HostHomeInfoBar.tsx'), 'utf8')
const home = readInUseHomeViewSource()
const dock = readFileSync(join(here, 'LauncherDock.tsx'), 'utf8')
const nav = readFileSync(join(here, '../app/useAppNavigation.ts'), 'utf8')
const slots = readFileSync(join(here, '../lib/launcher/dockSlots.ts'), 'utf8')
const homeCss = readFileSync(join(here, '../styles/in-use-home.css'), 'utf8')

describe('mine peer menu chrome', () => {
  it('keeps list/grid on the info bar and drops in-grid back', () => {
    assert.match(info, /peerMenuLayout/)
    assert.match(info, /mine-peer-menu-layout/)
    assert.match(info, /host-home-info-layout/)
    assert.match(home, /peerMenuLayout=\{peerMenuLayout\}/)
  })

  it('slides folder drill with dual-pane stage and host motion short-circuit', () => {
    assert.match(homeCss, /--mine-peer-menu-ms/)
    assert.match(homeCss, /@keyframes mine-peer-menu-enter-forward/)
    assert.match(homeCss, /@keyframes mine-peer-menu-leave-forward/)
    assert.match(homeCss, /@keyframes mine-peer-menu-enter-back/)
    assert.match(homeCss, /@keyframes mine-peer-menu-leave-back/)
    assert.match(homeCss, /translate3d\(100%,\s*0,\s*0\)/)
    assert.match(homeCss, /translate3d\(-28%,\s*0,\s*0\)/)
    assert.match(homeCss, /data-host-ui-motion='off'/)
    assert.match(homeCss, /prefers-reduced-motion:\s*reduce/)
  })

  it('scene system back peels folders then leaves SV before finish', () => {
    assert.match(nav, /__sepzokHomeBack/)
    assert.match(nav, /leaveSessionViewsMobileHost/)
    assert.match(
      nav,
      /if \(v === 'scene'\) \{[\s\S]*?homeBack[\s\S]*?leaveSessionViewsMobileHost[\s\S]*?back_unhandled/,
    )
  })

  it('device menu is the dock sixth seat', () => {
    assert.match(slots, /LAUNCHER_DOCK_DEVICES_SLOT/)
    assert.match(slots, /id: 'devices'/)
    assert.match(slots, /id: 'smartphone'/)
    assert.match(dock, /publishHomeDeviceDock|readHomeDeviceDock|HomeDeviceMenu/)
    assert.match(dock, /launcher-dock--with-device/)
    assert.match(home, /publishHomeDeviceDock/)
    assert.doesNotMatch(home, /deviceMenu=\{/)
  })

  it('info-bar device trigger is stroke icon inside the tips shell', () => {
    assert.match(
      info,
      /className=\{shellClass\}[\s\S]*?\{devicesLeading\}[\s\S]*?host-home-info-facet-body/,
    )
    assert.match(info, /host-home-info-devices/)
    assert.match(info, /placement="toolbar"/)
    assert.match(homeCss, /\.host-home-info-device-btn\s*\{/)
    assert.match(homeCss, /\.host-home-info-device-name\s*\{/)
    assert.doesNotMatch(
      homeCss,
      /\.host-home-info-device-btn\s*\{[^}]*width:\s*44px/s,
    )
    assert.match(
      homeCss,
      /\.host-home-info-device-btn\s*\{[^}]*background:\s*transparent/s,
    )
    assert.match(
      homeCss,
      /\.host-home-info-tips,\s*\n\.host-home-info-parked\s*\{[^}]*background:\s*transparent/s,
    )
    assert.doesNotMatch(
      homeCss,
      /\.host-home-info-tips,\s*\n\.host-home-info-parked\s*\{[^}]*border-radius:\s*999px/s,
    )
    assert.match(info, /chipOwnsTitle/)
    assert.match(info, /hideTips: chipOwnsTitle \? false : hideTips/)
    assert.match(info, /hasLinked: chipOwnsTitle \? false/)
    assert.match(info, /data-testid="home-info-tip"/)
    assert.match(info, /data-testid="home-info-device-status"/)
    assert.match(
      homeCss,
      /\.home-device-menu--toolbar\s*>\s*\.home-device-menu-panel\s*\{[^}]*top:\s*calc\(100%/s,
    )
  })
})
