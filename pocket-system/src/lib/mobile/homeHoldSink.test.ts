import { readStudioCss } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readInUseHomeViewSource } from '../../views/home/readInUseHomeViewSource.mjs'
import { bindChatHoldHost, chatHoldOpenTarget } from './chatHoldHost.ts'
import {
  HOME_HOLD_CLASS_HIDDEN,
  HOME_HOLD_GLASS_VAR,
  HOME_HOLD_REDUCED_GLASS,
  HOME_HOLD_SNAP_ATTR,
  homeHoldDisplayedTarget,
  homeHoldEase,
  homeHoldShowsVoiceTranscript,
  homeHoldUnderlayTitle,
  homeHoldVisual,
  paintHomeHoldElement,
  stepHomeHoldSettle,
  type HomeHoldPaintTarget,
} from './homeHoldSink.ts'
import {
  armHomeHoldSnap,
  cancelHomeHoldSink,
  commitHomeHoldSink,
  releaseHomeHoldSheet,
} from './homeHoldSinkMotion.ts'
import { readStyleBundle } from '../../styles/styleBundle.ts'

const here = dirname(fileURLToPath(import.meta.url))

function fakeSheet(): HomeHoldPaintTarget & {
  classes: Set<string>
  vars: Record<string, string>
} {
  const classes = new Set<string>()
  const vars: Record<string, string> = {}
  return {
    classes,
    vars,
    style: {
      transition: '',
      setProperty(name: string, value: string) {
        vars[name] = value
      },
      removeProperty(name: string) {
        delete vars[name]
      },
    },
    classList: {
      add(token: string) {
        classes.add(token)
      },
      remove(token: string) {
        classes.delete(token)
      },
    },
  }
}

describe('home hold sink', () => {
  afterEach(() => {
    bindChatHoldHost(null)
  })

  it('thins fast without hiding at the end of the press', () => {
    assert.equal(homeHoldVisual(0, false).glass, 0)
    assert.equal(homeHoldVisual(1, false).glass, 1)
    let prev = -1
    for (const linear of [0, 0.1, 0.25, 0.5, 0.75, 1]) {
      const frame = homeHoldVisual(linear, false)
      assert.ok(frame.glass >= prev)
      prev = frame.glass
    }
    // Ease-out: most of the thinning lands in the first part of the press.
    assert.ok(homeHoldEase(0.25) > 0.5)
    assert.ok(homeHoldEase(0.5) > 0.85)
    assert.equal(Object.keys(homeHoldVisual(0.5, false)).join(), 'glass')
  })

  it('continues from the current glass instead of jumping to solid', () => {
    const frame = homeHoldVisual(0, false, 0.4)
    assert.equal(frame.glass, 0.4)
    assert.equal(homeHoldVisual(1, false, 0.4).glass, 1)
  })

  it('reduced motion stays short of hidden', () => {
    const frame = homeHoldVisual(1, true, 0.4)
    assert.equal(frame.glass, HOME_HOLD_REDUCED_GLASS)
    assert.ok(frame.glass > 0)
    assert.ok(frame.glass < 1)
  })

  it('cancel thickens back to solid and never overshoots', () => {
    let glass = 0.9
    let velocity = 0
    let min = glass
    let settled = false
    for (let i = 0; i < 180 && !settled; i += 1) {
      const step = stepHomeHoldSettle(glass, velocity, 0.016)
      glass = step.glass
      velocity = step.velocity
      if (glass < min) min = glass
      settled = step.settled
    }
    assert.equal(settled, true)
    assert.equal(glass, 0)
    assert.ok(min >= 0)
  })

  it('commit hide is instant, not a timed fade', () => {
    const el = fakeSheet()
    paintHomeHoldElement(el, homeHoldVisual(1, false), 'hidden')
    assert.equal(el.style.transition, 'none')
    assert.equal(el.vars[HOME_HOLD_GLASS_VAR], undefined)
    assert.equal(el.classes.has(HOME_HOLD_CLASS_HIDDEN), true)
    assert.equal(/opacity\s+\d/.test(el.style.transition), false)
  })

  it('mirrors glass onto the stack so the underlay can cover one wallpaper', () => {
    const stack = fakeSheet()
    const el = fakeSheet()
    ;(el as { parentElement?: unknown }).parentElement = stack
    paintHomeHoldElement(el, homeHoldVisual(0.5, false), 'track')
    assert.equal(stack.vars[HOME_HOLD_GLASS_VAR], el.vars[HOME_HOLD_GLASS_VAR])
    paintHomeHoldElement(el, homeHoldVisual(1, false), 'hidden')
    assert.equal(el.vars[HOME_HOLD_GLASS_VAR], undefined)
    assert.equal(stack.vars[HOME_HOLD_GLASS_VAR], '1')
    paintHomeHoldElement(el, homeHoldVisual(0, false), 'rest')
    assert.equal(stack.vars[HOME_HOLD_GLASS_VAR], undefined)
  })

  it('snap flag lives from the open call until release, and survives a late pointercancel', () => {
    const attrs = new Map<string, string>()
    const saved = (globalThis as { document?: unknown }).document
    const savedElement = (globalThis as { HTMLElement?: unknown }).HTMLElement
    ;(globalThis as { HTMLElement?: unknown }).HTMLElement = class {}
    ;(globalThis as { document?: unknown }).document = {
      documentElement: {
        setAttribute: (k: string, v: string) => attrs.set(k, v),
        removeAttribute: (k: string) => attrs.delete(k),
      },
      querySelector: () => null,
    }
    try {
      armHomeHoldSnap()
      assert.equal(attrs.get(HOME_HOLD_SNAP_ATTR), '1')
      // The open call failed: the press cancels and the flag goes.
      cancelHomeHoldSink()
      assert.equal(attrs.has(HOME_HOLD_SNAP_ATTR), false)
      // The open call worked: a late pointercancel must not clear it.
      armHomeHoldSnap()
      commitHomeHoldSink({ kind: 'voice' })
      cancelHomeHoldSink()
      assert.equal(attrs.get(HOME_HOLD_SNAP_ATTR), '1')
      // Returning to home releases it, so the back motion stays normal.
      releaseHomeHoldSheet()
      assert.equal(attrs.has(HOME_HOLD_SNAP_ATTR), false)
    } finally {
      releaseHomeHoldSheet()
      ;(globalThis as { document?: unknown }).document = saved
      ;(globalThis as { HTMLElement?: unknown }).HTMLElement = savedElement
    }
  })

  it('holds do not borrow a dictation transcript', () => {
    const app = { kind: 'app' as const, appId: 'a1' }
    assert.equal(homeHoldShowsVoiceTranscript(app), false)
    assert.equal(
      homeHoldShowsVoiceTranscript(
        homeHoldDisplayedTarget(app, null),
      ),
      false,
    )
    assert.equal(homeHoldShowsVoiceTranscript({ kind: 'voice' }), false)
    assert.equal(homeHoldShowsVoiceTranscript(null), false)
    assert.equal(
      homeHoldUnderlayTitle(app, '记花销', '对话'),
      '记花销',
    )
    assert.equal(
      homeHoldUnderlayTitle(
        { kind: 'sv', scopeKey: 'k', spacePath: '/tmp/space', title: '菜单' },
        null,
        '对话',
      ),
      '菜单',
    )
  })

  it('a host that does not open the destination reports false', () => {
    assert.equal(chatHoldOpenTarget({ kind: 'voice' }), false)
    bindChatHoldHost({
      openTarget: () => false,
      startVoiceListen() {},
      endVoiceListen() {},
      startStudioListen() {},
      endStudioListen() {},
    })
    assert.equal(chatHoldOpenTarget({ kind: 'app', appId: 'missing' }), false)
  })

  it('wires the sheet, the instant hide, and the failed-open spring', () => {
    const overlay = readFileSync(
      join(here, '../../components/ChatHoldOverlay.tsx'),
      'utf8',
    )
    const view = readInUseHomeViewSource()
    const css = readFileSync(join(here, '../../styles/in-use-home.css'), 'utf8')
    const underlay = readFileSync(
      join(here, '../../components/HomeHoldUnderlay.tsx'),
      'utf8',
    )
    const motion = readFileSync(join(here, 'homeHoldSinkMotion.ts'), 'utf8')
    const sink = readFileSync(join(here, 'homeHoldSink.ts'), 'utf8')
    assert.match(overlay, /beginHomeHoldSink\(\)/)
    assert.match(
      overlay,
      /const opened = armed\.target \? chatHoldOpenTarget\(armed\.target\) : false/,
    )
    assert.match(
      overlay,
      /if \(opened\) \{\s*commitHomeHoldSink\(armed\.target\)/,
    )
    assert.match(overlay, /else cancelHomeHoldSink\(\)/)
    assert.match(overlay, /if \(pressing\) cancelHomeHoldSink\(\)/)
    assert.match(view, /data-home-hold-sheet/)
    assert.match(view, /HomeHoldUnderlay/)
    assert.match(
      view,
      /useLayoutEffect\(\(\) => \{\s*if \(paneActive\) releaseHomeHoldSheet\(\)/,
    )
    assert.match(
      css,
      /\.in-use-home--launcher > \.home-hold-stack\s*\{[^}]*flex:\s*1 1 auto/,
    )
    assert.match(
      css,
      /\.in-use-home--launcher > \.home-hold-stack > \.home-hold-sheet\s*\{[^}]*display:\s*flex/,
    )
    assert.match(
      css,
      /\.home-hold-sheet\.is-hidden\s*\{[^}]*visibility:\s*hidden[^}]*transition:\s*none/s,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper\] \.home-hold-stack\.is-live \.home-hold-sheet::before\s*\{[^}]*background-image:\s*none/,
    )
    assert.doesNotMatch(
      css,
      /html\[data-host-wallpaper\] \.home-hold-stack\.is-live \.home-hold-sheet::before\s*\{[^}]*var\(--host-wallpaper\)/,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper\] \.home-hold-stack\.is-live \.home-hold-under\s*\{[^}]*opacity:\s*calc\(\s*1 - \(1 - var\(--home-hold-glass, 0\)\) \* \(1 - var\(--home-hold-glass, 0\)\)\s*\)/s,
    )
    // The sheet keeps its size: no depth, no scale, no blur in the hold paint.
    const holdCss = css.slice(css.indexOf('.home-hold-stack.is-live .home-hold-under'))
    const holdBlock = holdCss.slice(0, holdCss.indexOf('.chat-hold-overlay {'))
    assert.doesNotMatch(holdBlock, /perspective|preserve-3d|scale\(|translate/)
    assert.doesNotMatch(holdBlock, /backdrop-filter/)
    assert.doesNotMatch(css, /is-depth/)
    assert.doesNotMatch(motion, /is-depth|translate|scale\(/)
    assert.doesNotMatch(sink, /translateZ|translate3d|scale\(/)
    assert.match(
      holdBlock,
      /\.home-hold-sheet\.is-holding[\s\S]*opacity:\s*calc\(1 - var\(--home-hold-glass/,
    )
    assert.match(overlay, /armHomeHoldSnap\(\)\s*const opened/)
    const chrome = readStyleBundle(join(here, '../../styles/host-chrome.css'))
    const studio = readStudioCss()
    assert.match(
      chrome,
      /html\[data-home-hold-snap\] \.host-launcher-app\.is-entering\s*\{[^}]*animation-duration:\s*0\.01ms/,
    )
    assert.match(
      studio,
      /html\[data-home-hold-snap\] \.studio-session-host\.is-entering\s*\{[^}]*animation-duration:\s*0\.01ms/,
    )
    // Snap keyframes are still (opacity 1, no transform) and keep the original
    // keyframe name inside theirs: the enter hooks match animationend by name.
    assert.match(
      chrome,
      /\.host-launcher-app\.is-entering\s*\{[^}]*animation-name:\s*host-launcher-enter-snap/,
    )
    assert.match(chrome, /@keyframes host-launcher-enter-snap\s*\{\s*from,\s*to\s*\{[^}]*transform:\s*none/)
    assert.match(
      studio,
      /\.studio-session-host\.is-entering\s*\{[^}]*animation-name:\s*studio-surface-enter-snap/,
    )
    assert.match(studio, /@keyframes studio-surface-enter-snap\s*\{\s*from,\s*to\s*\{[^}]*transform:\s*none/)
    assert.doesNotMatch(chrome, /data-home-hold-snap[^{]*is-exiting/)
    // The home's own page head hides inside the sheet only; the underlay page keeps its head.
    const homeCss = readFileSync(join(here, '../../styles/in-use-home.css'), 'utf8')
    assert.match(homeCss, /\.in-use-home--launcher \.home-hold-sheet \.host-page-head\s*\{\s*display:\s*none/)
    assert.doesNotMatch(homeCss, /\.in-use-home--launcher \.host-page-head\s*\{/)
    assert.match(underlay, /HostChatThreadFrame/)
    assert.match(underlay, /root-host-chat-foot-spacer/)
    assert.doesNotMatch(underlay, /HostChatComposer/)
    assert.match(
      readFileSync(join(here, '../../views/library/VoiceChatPage.tsx'), 'utf8'),
      /HostChatThreadFrame/,
    )
    assert.equal(underlay.includes('nodeScopeChat'), false)
    assert.match(motion, /data-home-hold-sheet/)
    assert.match(motion, /is-live/)
    assert.match(motion, /requestAnimationFrame/)
    assert.equal(motion.includes('setState'), false)
  })
})
