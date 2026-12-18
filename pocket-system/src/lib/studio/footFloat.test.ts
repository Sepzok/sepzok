import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8')

describe('create sheet transient blocks do not change layout', () => {
  const src = read('views/studio/StudioCreateSheet.tsx')
  const open = src.indexOf('className="studio-create-foot-float"')
  const close = src.indexOf('ref={actionsRef}')

  it('keeps every conditional block inside the floating container', () => {
    assert.ok(open > 0 && close > open)
    const inside = src.slice(open, close)
    for (const needle of [
      '{autofixNote ?',
      '{restoreNote ?',
      '{sessionUsageLine ?',
      '{continueBar}',
      '{autoMakeBanner &&',
      'studio-create-foot-stop',
    ]) {
      assert.ok(inside.includes(needle), `${needle} must sit in the float`)
    }
    const foot = src.slice(src.indexOf('className="studio-create-sheet-foot"'), open)
    for (const needle of ['autofixNote', 'restoreNote', 'continueBar', 'sessionUsageLine']) {
      assert.ok(!foot.includes(needle), `${needle} must not render before the float in the foot`)
    }
  })

  it('the float is out of flow, above the foot', () => {
    const css = read('styles/studio/studio-create-sheet-body.part2.css')
    const start = css.indexOf('.studio-create-foot-float {')
    const rule = css.slice(start, css.indexOf('}', start))
    assert.match(rule, /position:\s*absolute/)
    assert.match(rule, /bottom:\s*calc\(100%/)
    assert.match(css, /\.studio-create-foot-float:empty\s*\{\s*display:\s*none/)
  })

  it('reserves the visible float height only in the scrollable plan', () => {
    assert.match(src, /ro\.observe\(lane\)/)
    assert.match(src, /lane\?\.offsetHeight\s*\? Math\.max\(0, sheet\.getBoundingClientRect\(\)\.bottom - lane\.getBoundingClientRect\(\)\.top\)\s*: 0/)
    assert.match(src, /sheet\.style\.setProperty\('--studio-plan-notice-inset'/)
    const css = read('styles/studio/studio-create-foot.css')
    assert.match(css, /\.studio-create-peer-page\.is-plan-page\s*\{[^}]*margin-bottom: var\(--studio-plan-notice-inset, 0px\)/)
  })

  it('the auto-make banner leaves on its own and can be closed', () => {
    const banner = read('views/studio/createPlanFootSlot.tsx')
    assert.match(banner, /AUTO_MAKE_BANNER_MS/)
    assert.match(banner, /window\.setTimeout\(\(\) => dismissRef\.current\(\)/)
    assert.match(banner, /create-plan-auto-make-dismiss/)
    const sheet = read('views/studio/StudioCreateSheet.tsx')
    assert.match(sheet, /onDismiss=\{onDismissAutoMakeBanner\}/)
    const block = read('views/studio/view/StudioCreateSheetBlock.tsx')
    assert.match(block, /onDismissAutoMakeBanner=\{\(\) => setAutoMakeBanner\(false\)\}/)
  })

  it('autofix Notice can be closed on every surface that shows it', () => {
    const sheet = read('views/studio/StudioCreateSheet.tsx')
    assert.match(
      sheet,
      /autofixNote \?[\s\S]*?<Notice[\s\S]*?onDismiss=\{onDismissAutofixNote\}/,
    )
    const block = read('views/studio/view/StudioCreateSheetBlock.tsx')
    assert.match(block, /onDismissAutofixNote=\{dismissAutofixNote\}/)
    const simple = read('views/studio/StudioSimpleChat.tsx')
    assert.match(
      simple,
      /autofixNote \?[\s\S]*?<Notice[\s\S]*?onDismiss=\{onDismissAutofixNote\}/,
    )
    const tech = read('views/studio/StudioTechnicalChat.tsx')
    assert.match(
      tech,
      /autofixNote \?[\s\S]*?<Notice[\s\S]*?onDismiss=\{onDismissAutofixNote\}/,
    )
    const dock = read('views/studio/view/StudioSessionDock.tsx')
    assert.match(dock, /onDismissAutofixNote:\s*dismissAutofixNote/)
    const run = read('views/studio/useStudioAgentRun.ts')
    assert.match(run, /const dismissAutofixNote = \(\) =>/)
    assert.match(run, /dismissedAutofixClusterRef\.current = key/)
    assert.match(run, /if \(autofixBusy\.current\) \{\s*stop\(\)/)
  })

  it('the float is a transparent lane; each block is its own card', () => {
    const css = read('styles/studio/studio-create-sheet-body.part2.css')
    const start = css.indexOf('.studio-create-foot-float {')
    const lane = css.slice(start, css.indexOf('}', start))
    assert.doesNotMatch(lane, /background|border:|box-shadow/)
    assert.match(lane, /padding:/)
    assert.match(css, /\.studio-create-foot-float > \*:not\(\.studio-create-foot-stop\)\s*\{[^}]*background/)
    assert.match(
      css,
      /\.studio-create-foot-float > \*:not\(\.studio-create-foot-stop\)\s*\{[^}]*border-radius:[^}]*box-shadow:\s*var\(--glass-card-shadow\)/s,
    )
  })

  it('the underlay band fades the cut edge and never clips the sheet scene', () => {
    const css = read('styles/studio/studio-preview-stage.css')
    assert.match(css, /data-peek-frozen='1'\]\[data-scene='base'\]/)
    assert.match(css, /-webkit-mask-image/)
    const skel = css.slice(css.indexOf('.studio-create-skeleton {'))
    assert.match(skel.slice(0, skel.indexOf('}')), /var\(--context-sheet-height/)
  })
})

describe('studio stage notes do not resize the stage', () => {
  it('renders every transient Notice inside the out-of-flow layer', () => {
    const src = read('views/studio/view/useStudioPreviewStage.tsx')
    const open = src.indexOf('className="studio-transient-layer"')
    const close = src.indexOf('<StudioPortPicker')
    assert.ok(open > 0 && close > open)
    const inside = src.slice(open, close)
    for (const needle of ['dismissBusyNote', 'rewardAdNote', 'repairHint', 'pinHomeHint', 'restoreNote']) {
      assert.ok(inside.includes(needle), `${needle} must sit in the layer`)
    }
    const before = src.slice(src.indexOf('overlayInspectComposer ? ('), open)
    assert.ok(!/<Notice\b/.test(before), 'no Notice may render in flow before the layer')
  })

  it('the layer is absolute and takes no pointer input itself', () => {
    const css = read('styles/studio/studio-shell.css')
    const start = css.indexOf('.studio-transient-layer {')
    const rule = css.slice(start, css.indexOf('}', start))
    assert.match(rule, /position:\s*absolute/)
    assert.match(rule, /pointer-events:\s*none/)
    assert.match(rule, /var\(--safe-top/)
  })
})

