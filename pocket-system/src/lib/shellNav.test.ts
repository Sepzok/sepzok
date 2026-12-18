import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import { setLocaleForTests } from './i18n/runtime.ts'
import {
  DEFAULT_SHELL_TABS,
  cycleShellTab,
  isDockCycleTab,
  ensureRequiredHostTabs,
  getPrimaryAppSlot,
  isShellPinnedApp,
  matchShellAppTab,
  resolveActiveShellTabKey,
  resolveShellTabs,
  shouldShowBottomNav,
  validateShellNav,
  validateShellTabs,
  type ShellTab,
} from './shellNav.ts'

describe('shellNav', () => {
  beforeEach(() => {
    setLocaleForTests('zh-CN')
  })

  it('defaults when nav missing', () => {
    const tabs = resolveShellTabs(undefined)
    assert.equal(tabs.length, DEFAULT_SHELL_TABS.length)
    assert.deepEqual(
      tabs.map((t) => t.type),
      ['library', 'discover', 'settings'],
    )
  })

  it('fills missing required host seats', () => {
    const tabs = ensureRequiredHostTabs([{ type: 'home' }])
    assert.ok(tabs.some((t) => t.type === 'library'))
    assert.ok(tabs.some((t) => t.type === 'discover'))
    assert.ok(tabs.some((t) => t.type === 'settings'))
  })

  it('validates custom tabs', () => {
    const tabs = validateShellTabs([
      { type: 'home', label: '主页' },
      { type: 'settings' },
    ])
    assert.equal(tabs.length, 2)
    assert.equal(tabs[0]?.label, '主页')
  })

  it('rejects app tab without appId and duplicates', () => {
    assert.throws(() => validateShellTabs([{ type: 'app' }]), /appId/)
    assert.throws(
      () => validateShellTabs([{ type: 'home' }, { type: 'home' }]),
      /重复/,
    )
  })

  it('parseSkin-style nav optional', () => {
    assert.equal(validateShellNav(undefined), undefined)
    assert.equal(validateShellNav(null), undefined)
    const nav = validateShellNav({
      tabs: [{ type: 'library' }, { type: 'settings' }],
    })
    assert.equal(nav?.tabs.length, 2)
  })

  it('matches pinned app by presetId', () => {
    const tabs = resolveShellTabs({
      tabs: [
        { type: 'home' },
        { type: 'app', appId: 'today-workbench' },
        { type: 'library' },
        { type: 'discover' },
        { type: 'settings' },
      ],
    })
    const hit = matchShellAppTab(tabs, {
      id: 'app_xyz',
      presetId: 'today-workbench',
    })
    assert.ok(hit)
    assert.equal(hit?.type, 'app')
    assert.equal(isShellPinnedApp(tabs, 'app_xyz', 'today-workbench'), true)
  })

  it('resolveActiveShellTabKey + shouldShowBottomNav', () => {
    const tabs = resolveShellTabs(undefined)
    assert.equal(
      resolveActiveShellTabKey({ view: 'home', tabs }),
      'home',
    )
    assert.equal(
      resolveActiveShellTabKey({ view: 'discover', tabs }),
      'discover',
    )
    assert.equal(
      shouldShowBottomNav({ view: 'discover', tabs }),
      false,
    )
    assert.equal(shouldShowBottomNav({ view: 'home', tabs }), true)
    assert.equal(shouldShowBottomNav({ view: 'library', tabs }), false)
    assert.equal(shouldShowBottomNav({ view: 'settings', tabs }), false)
    assert.equal(
      shouldShowBottomNav({ view: 'run', activeAppId: 'other', tabs }),
      false,
    )
    assert.equal(shouldShowBottomNav({ view: 'studio', tabs }), false)
    assert.equal(shouldShowBottomNav({ view: 'onboarding', tabs }), false)
    assert.equal(shouldShowBottomNav({ view: 'ondevice-setup', tabs }), false)
    assert.equal(shouldShowBottomNav({ view: 'display-cast', tabs }), false)
  })

  it('getPrimaryAppSlot is absent on default seats', () => {
    const tabs = resolveShellTabs(undefined)
    assert.equal(getPrimaryAppSlot(tabs), undefined)
  })

  it('cycles only launcher home; skins cannot add dock pages', () => {
    const tabs = [...DEFAULT_SHELL_TABS]
    assert.equal(cycleShellTab(tabs, 'home', 1), null)
    assert.equal(tabs.filter(isDockCycleTab).length, 0)
  })

  it('skips app and studio seats so left/right drag stays on real dock pages', () => {
    const tabs: ShellTab[] = [
      { type: 'home' },
      { type: 'app', appId: 'today-workbench' },
      { type: 'library' },
      { type: 'studio' },
      { type: 'discover' },
      { type: 'settings' },
    ]
    assert.equal(tabs.filter(isDockCycleTab).length, 1)
    assert.equal(cycleShellTab(tabs, 'home', 1), null)
  })
})
