import { readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import { readLibraryCss } from '../../../scripts/lib/read-styles-source.mjs'
import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readInUseHomeViewSource } from '../../views/home/readInUseHomeViewSource.mjs'
import {
  OPEN_VIA_HOME_FALLBACK_MS,
  OPEN_VIA_HOME_PULSE_MS,
  OPEN_VIA_HOME_SETTLE_MS,
  clearOpenViaHome,
  openViaHomeDelayMs,
  peekOpenViaHome,
  requestOpenViaHome,
  resetOpenViaHomeForTests,
  shouldKeepOpenViaHomeTimer,
  takeOpenViaHome,
} from './openViaHome.ts'

const here = dirname(fileURLToPath(import.meta.url))

afterEach(() => {
  resetOpenViaHomeForTests()
})

describe('openViaHome', () => {
  it('holds one app id until take', () => {
    requestOpenViaHome('app-1')
    assert.equal(peekOpenViaHome(), 'app-1')
    assert.equal(takeOpenViaHome(), 'app-1')
    assert.equal(peekOpenViaHome(), null)
    assert.equal(takeOpenViaHome(), null)
  })

  it('pulses when the icon is on home, otherwise waits then opens', () => {
    assert.equal(
      openViaHomeDelayMs(true),
      OPEN_VIA_HOME_SETTLE_MS + OPEN_VIA_HOME_PULSE_MS,
    )
    assert.equal(openViaHomeDelayMs(false), OPEN_VIA_HOME_FALLBACK_MS)
    assert.equal(OPEN_VIA_HOME_SETTLE_MS, 500)
    assert.equal(OPEN_VIA_HOME_PULSE_MS, 900)
    assert.equal(OPEN_VIA_HOME_FALLBACK_MS, 1800)
    assert.equal(openViaHomeDelayMs(true), 1400)
    assert.ok(openViaHomeDelayMs(true) < 1800)
    assert.ok(openViaHomeDelayMs(true) < OPEN_VIA_HOME_FALLBACK_MS)
    assert.ok(openViaHomeDelayMs(true) < 2500)
    assert.equal(
      shouldKeepOpenViaHomeTimer({
        pendingId: 'a',
        armedFor: 'a',
        armedFound: true,
        nowFound: true,
      }),
      true,
    )
    assert.equal(
      shouldKeepOpenViaHomeTimer({
        pendingId: 'a',
        armedFor: 'a',
        armedFound: false,
        nowFound: true,
      }),
      false,
    )
    assert.equal(
      shouldKeepOpenViaHomeTimer({
        pendingId: 'a',
        armedFor: 'b',
        armedFound: false,
        nowFound: false,
      }),
      false,
    )
  })

  it('ignores a blank id', () => {
    requestOpenViaHome('  ')
    assert.equal(peekOpenViaHome(), null)
    clearOpenViaHome()
  })
})

describe('openViaHome wiring', () => {
  it('bottom 运行 and preview 去使用 collapse to the underlay; parked 去使用 still opens directly', () => {
    const view = readStudioViewSource()
    const router = readFileSync(join(here, '../../app/AppRouter.tsx'), 'utf8')
    assert.match(view, /persistCreateReveal/)
    assert.doesNotMatch(view, /onOpenViaHome|persistCreateThenOpenViaHome/)
    assert.match(view, /collapseCreateWindowToRunningApp\(\{[\s\S]*?persistCreateReveal,/)
    assert.match(
      view,
      /onOpen:\s*createModeRunEnabled && !emptyStarterPreview && !isHomeApp\(app\)\s*\?\s*openCreateRun/,
    )
    const at = view.indexOf('const persistCreateReveal')
    const end = view.indexOf('const applyCreatePage', at)
    assert.ok(at >= 0 && end > at)
    const body = view.slice(at, end)
    assert.match(body, /patchAppName\(appRef\.current, nameDraftRef\.current\)/)
    assert.match(body, /persistLauncherReveal\(\)/)
    assert.doesNotMatch(body, /saveCreateDiscussion|onOpenViaHome|goHome/)
    assert.doesNotMatch(view, /onUseApp\(appRef/)
    assert.match(view, /onUse:\s*parkedUse && onUseApp/)
    assert.doesNotMatch(router, /requestOpenViaHome|onOpenViaHome/)
    assert.match(router, /onUseApp=\{\(appId\) => \{[\s\S]*dropSession\(appId\)[\s\S]*leaveStudioToRun\(appId[\s\S]*openRun\(appId\)/)
  })

  it('home pulses the icon then opens the real app', () => {
    const home = readInUseHomeViewSource()
    const cell = readFileSync(
      join(here, '../../components/LibraryAppsIconCell.tsx'),
      'utf8',
    )
    const css = readLibraryCss()
    const homeCss = readFileSync(join(here, '../../styles/in-use-home.css'), 'utf8')
    assert.match(home, /peekOpenViaHome/)
    assert.match(home, /takeOpenViaHome/)
    assert.match(home, /clearOpenViaHome/)
    assert.match(home, /openViaHomeDelayMs/)
    assert.match(home, /onOpenAppRef/)
    assert.match(home, /cellKey/)
    assert.match(home, /shouldKeepOpenViaHomeTimer/)
    // Leaving Home before the pulse must cancel — else delayed openRun covers a newer Studio.
    assert.match(home, /if \(!paneActive\) \{\s*[\s\S]*?clearOpenViaHome\(\)/)
    assert.match(home, /if \(!paneActiveRef\.current\) \{\s*[\s\S]*?clearOpenViaHome\(\)/)
    const launcher = readFileSync(
      join(here, '../../app/useStudioLauncher.ts'),
      'utf8',
    )
    assert.match(launcher, /clearOpenViaHome\(\)/)
    assert.match(launcher, /Cancel Home/)
    const appRoot = readFileSync(join(here, '../../app/useAppOpenRun.ts'), 'utf8')
    assert.match(
      appRoot,
      /viewRef\.current === 'studio'[\s\S]*?activeIdRef\.current !== id/,
    )
    assert.match(home, /focusCellId=\{handoffId\}/)
    assert.match(home, /saveHomeScope\('mine'\)/)
    assert.match(
      home,
      /in-use-home--launcher:not\(\.in-use-home--linked\)/,
    )
    assert.match(home, /homeScope !== 'mine'/)
    assert.doesNotMatch(
      home,
      /cellsRef\.current\.some\([\s\S]*?cell\.id === id/,
    )
    assert.match(home, /paneActive/)
    assert.match(home, /handoff=\{!manageSession && handoffId === app\.id\}/)
    assert.match(home, /handoffActive/)
    assert.match(
      home,
      /handoffId && cells\.some\(\(cell\) => cell\.kind === 'app' && cell\.id === handoffId\)/,
    )
    assert.match(home, /is-handoff-active/)
    assert.match(home, /setSearchQuery\(\(query\) => \(query \? '' : query\)\)/)
    assert.match(home, /openAppDuringHandoff/)
    assert.match(home, /handoffActive\) return/)
    assert.match(
      home,
      /if \(handoffId === id\) \{[\s\S]*?clearHandoffTimer\(\)[\s\S]*?takeOpenViaHome\(\)/,
    )
    assert.match(cell, /data-app-id=\{appId\}/)
    assert.match(cell, /is-handoff/)
    assert.match(cell, /useAppIconPressGesture/)
    assert.match(cell, /enabled:\s*!selectMode && !disabled && !handoff/)
    assert.match(cell, /onPointerDown=\{press\.onPointerDown\}/)
    assert.match(
      css,
      /\.apps-icon-cell\.is-handoff \{[\s\S]*?z-index:\s*1/,
    )
    assert.match(
      css,
      /\.apps-icon-cell\.is-handoff \.apps-icon-badge-wrap::after \{[\s\S]*?border-radius:\s*var\(--radius-mark\);[\s\S]*?apps-icon-handoff-ring 700ms ease-out 1/,
    )
    assert.match(
      css,
      /\.apps-icon-cell\.is-handoff \.app-icon-badge \{[\s\S]*?apps-icon-handoff-pop 520ms/,
    )
    assert.match(
      css,
      /@keyframes apps-icon-handoff-ring \{[\s\S]*?scale\(1\.08\)[\s\S]*?opacity:\s*0;[\s\S]*?scale\(1\.28\)/,
    )
    assert.match(
      css,
      /@keyframes apps-icon-handoff-pop \{[\s\S]*?scale\(1\.08\)/,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper-tone='light'\][\s\S]*?\.apps-icon-badge-wrap::after[\s\S]*?#f8fafc/,
    )
    assert.match(css, /prefers-reduced-motion: reduce/)
    assert.match(
      css,
      /prefers-reduced-motion: reduce\) \{[\s\S]*?\.apps-icon-badge-wrap::after \{[\s\S]*?animation:\s*none/,
    )
    const afterKeyframe = (name: string) => {
      const parts = css.split(`@keyframes ${name}`)
      assert.equal(parts.length, 2)
      return parts[1].split('@keyframes')[0].split('@media')[0]
    }
    const ringBlock = afterKeyframe('apps-icon-handoff-ring')
    const popBlock = afterKeyframe('apps-icon-handoff-pop')
    const scales = (block: string) =>
      [...block.matchAll(/scale\(([0-9.]+)\)/g)].map((m) => Number(m[1]))
    const ringScales = scales(ringBlock)
    const popScales = scales(popBlock)
    assert.ok(ringScales.length >= 2)
    assert.ok(popScales.length >= 2)
    assert.ok(ringScales.every((n) => n <= 1.28))
    assert.ok(popScales.every((n) => n <= 1.08))
    // The selected icon color swatch owns a ring unrelated to the handoff.
    const outsideSwatch = css.replace(/^\.app-icon-picker-swatch\.is-selected\s*\{[^{}]*\}/m, '')
    assert.doesNotMatch(outsideSwatch, /0 0 0 3px var\(--color-accent\)/)
    assert.doesNotMatch(
      css,
      /\.apps-icon-cell\.is-handoff \.apps-icon-badge-wrap \{[^}]*border-radius:\s*22px/,
    )
    assert.doesNotMatch(
      css,
      /\.apps-icon-cell\.is-handoff \.apps-icon-badge-wrap::after \{[^}]*border-radius:\s*22%/,
    )
    assert.doesNotMatch(
      css,
      /\.apps-icon-cell\.is-handoff[\s\S]{0,400}outline-offset:\s*4px/,
    )
    assert.doesNotMatch(css, /apps-icon-handoff-ring 1000ms ease-out 2/)
    assert.doesNotMatch(css, /scale\(1\.22\)/)
    assert.doesNotMatch(css, /outline:\s*3px solid var\(--color-accent\)/)
    assert.match(
      homeCss,
      /html\[data-host-wallpaper\] \.host-page\.in-use-home\.is-handoff-active/,
    )
    assert.match(
      homeCss,
      /\.in-use-home\.is-handoff-active \.apps-icon-cell:not\(\.is-handoff\)/,
    )
    const dimBlock = homeCss.split('.in-use-home.is-handoff-active .apps-icon-cell:not(.is-handoff)')[1]
    assert.ok(dimBlock)
    const dimRule = dimBlock.split('}')[0]
    const dimOpacity = Number(/opacity:\s*(0\.[0-9]+)/.exec(dimRule)?.[1])
    assert.ok(dimOpacity >= 0.25 && dimOpacity <= 0.45)
    assert.match(dimRule, /pointer-events:\s*none/)
    assert.match(dimBlock.split('{')[0], /host-home-info/)
    assert.match(dimBlock.split('{')[0], /apps-screen-dots/)
    assert.match(
      homeCss,
      /\.in-use-home--launcher\.is-handoff-active[\s\S]{0,180}background:\s*rgb\(8 10 14 \/ 0\.28\)/,
    )
    assert.doesNotMatch(
      homeCss,
      /\.in-use-home\.is-handoff-active \.apps-icon-cell\.is-handoff \{[^}]*opacity:/,
    )
    assert.doesNotMatch(homeCss, /apps-screen-pane[\s\S]{0,80}handoff/)
    assert.doesNotMatch(homeCss, /in-use-home-handoff-veil|handoff-hole/)
    assert.doesNotMatch(home, /pointer-events/)
  })
})
