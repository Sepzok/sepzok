import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { DESKTOP_HOME_DOCK_SLOT, LAUNCHER_DOCK_SLOTS } from './dockSlots.ts'
import { readStyleBundle } from '../../styles/styleBundle.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('launcher dock', () => {
  it('fixes five product slots with dictation after 项目 (no create)', () => {
    assert.equal(DESKTOP_HOME_DOCK_SLOT.id, 'home')
    assert.equal(DESKTOP_HOME_DOCK_SLOT.shellTab, 'home')
    assert.equal(DESKTOP_HOME_DOCK_SLOT.icon.id, 'home')
    assert.deepEqual(
      LAUNCHER_DOCK_SLOTS.map((slot) => slot.id),
      ['project', 'dictation', 'manage', 'discover', 'settings'],
    )
    assert.equal(LAUNCHER_DOCK_SLOTS[1]?.id, 'dictation')
    assert.equal(LAUNCHER_DOCK_SLOTS[0]?.guideTarget, 'dock-project')
    assert.equal(LAUNCHER_DOCK_SLOTS[1]?.guideTarget, 'dock-dictation')
    assert.equal(LAUNCHER_DOCK_SLOTS[0]?.labelKey, 'chrome.dock.project')
    assert.doesNotMatch(
      LAUNCHER_DOCK_SLOTS.map((s) => s.id).join(','),
      /\bcreate\b/,
    )
    for (const slot of LAUNCHER_DOCK_SLOTS) {
      assert.match(slot.icon.background!, /^#[0-9a-fA-F]{6}$/)
      assert.equal(slot.icon.color, '#0f172a')
    }
    assert.equal(LAUNCHER_DOCK_SLOTS[0]?.icon.background, '#0f766e')
    assert.equal(LAUNCHER_DOCK_SLOTS[1]?.icon.background, '#334155')
    assert.equal(LAUNCHER_DOCK_SLOTS[2]?.icon.background, '#0ea5e9')
    assert.equal(LAUNCHER_DOCK_SLOTS[3]?.icon.background, '#7c3aed')
    assert.equal(LAUNCHER_DOCK_SLOTS[4]?.icon.background, '#475569')
  })

  it('dock dictation is hold-to-talk with a short-tap hint', () => {
    const src = readFileSync(join(here, '../../components/LauncherDock.tsx'), 'utf8')
    assert.match(src, /startDockHoldSession/)
    assert.match(src, /endDockHoldSession/)
    assert.match(src, /beginDictationPress/)
    assert.match(src, /eatFollowingClick/)
    assert.match(src, /isDictationShortTap/)
    assert.doesNotMatch(src, /mascot|Mascot|popal|Popal/)
    assert.match(src, /data-guide-target=\{slot\.guideTarget\}/)
    assert.match(src, /data-shell-tab=\{slot\.shellTab\}/)
    assert.match(src, /aria-current=\{current\}/)
    assert.match(src, /launcherDockSlotLabel\(slot\)/)
    assert.equal(LAUNCHER_DOCK_SLOTS[1]?.labelKey, 'chrome.dock.holdToTalk')
    const css = readStyleBundle(join(here, '../../styles/shell-nav.css'))
    assert.match(css, /\.launcher-dock-icon-wrap \{[^}]*flex:\s*0 0 36px/)
    assert.match(css, /\.launcher-dock-icon-wrap \{[^}]*min-height:\s*0/)
    const invite = readFileSync(join(here, '../../components/FirstRunInvite.tsx'), 'utf8')
    assert.match(invite, /PLUS_CREATE_SELECTOR/)
    assert.doesNotMatch(invite, /PLUS_MASCOT_NEST_SELECTOR|data-mascot-nest/)
  })

  it('ignores skin nav.tabs for the product dock', () => {
    assert.equal(LAUNCHER_DOCK_SLOTS.length, 5)
    assert.equal(LAUNCHER_DOCK_SLOTS[1]?.id, 'dictation')
    const nav = readFileSync(join(here, '../shellNav.ts'), 'utf8')
    assert.match(nav, /Launcher home is the only dock/)
    assert.doesNotMatch(
      LAUNCHER_DOCK_SLOTS.map((s) => s.id).join(','),
      /\bcreate\b/,
    )
  })
})
