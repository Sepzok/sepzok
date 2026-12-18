import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readStudioCss } from '../../../scripts/lib/read-studio-source.mjs'

const here = dirname(fileURLToPath(import.meta.url))

function read(name: string): string {
  return readFileSync(join(here, 'createPlan', name), 'utf8')
}

describe('plan item live wiring', () => {
  it('keeps pulse on rows but not live text under plan items', () => {
    const row = read('FeatureItemRow.tsx')
    const panel = readFileSync(join(here, 'CreatePlanPanel.tsx'), 'utf8')
    const chapters = readFileSync(join(here, 'CreatePlanChaptersView.tsx'), 'utf8')
    const pin = readFileSync(join(here, 'CreatePlanPin.tsx'), 'utf8')
    const liveBar = read('PlanLiveBar.tsx')
    const mark = read('StatusMark.tsx')
    const css = readStudioCss()

    assert.match(panel, /planItemWorkFocus/)
    assert.doesNotMatch(panel, /liveHost/)
    assert.doesNotMatch(panel, /planItemIsLiveHost/)
    assert.match(panel, /workActive=\{planItemShowsDoingPulse/)
    assert.match(panel, /pulseIndex=\{planItemPulseIndex/)
    assert.doesNotMatch(row, /PlanItemLiveLine/)
    assert.doesNotMatch(row, /liveHost/)
    assert.match(row, /--plan-pulse-i/)
    assert.match(row, /is-active/)
    assert.match(liveBar, /planItemLiveBarText/)
    assert.match(liveBar, /planItemLiveDisplayText/)
    assert.match(liveBar, /stickyLast/)
    assert.match(liveBar, /useStudioLlmLive/)
    assert.doesNotMatch(liveBar, /planItemId/)
    assert.match(mark, /pulse/)
    assert.match(mark, /is-pulse/)
    assert.match(chapters, /planItemWorkFocus/)
    assert.doesNotMatch(chapters, /PlanItemLiveLine/)
    assert.match(pin, /CreatePlanChaptersView[\s\S]*busy=\{busy\}/)
    const doingCheck = css.match(
      /\.studio-create-plan-check\.is-pulse,\s*\.studio-create-plan-check\[data-status='doing'\]\s*\{[^}]+\}/,
    )
    assert.ok(doingCheck)
    assert.match(doingCheck[0], /box-shadow:/)
    assert.doesNotMatch(doingCheck[0], /animation:/)
    assert.match(chapters, /--plan-pulse-i/)
    assert.doesNotMatch(
      css,
      /\.studio-plan-chapter-lines li\.is-active[\s\S]{0,80}animation:[\s\S]*infinite/,
    )
    assert.match(css, /prefers-reduced-motion: reduce/)
    assert.match(css, /studio-create-plan-live-bar/)
  })

  it('PlanLiveBar uses ProcessLiveLine marquee and stop; sheet mounts above pick hint', () => {
    const liveBar = read('PlanLiveBar.tsx')
    const sheet = readFileSync(join(here, 'StudioCreateSheet.tsx'), 'utf8')
    const css = readStudioCss().replace(/\/\*[\s\S]*?\*\//g, '')

    assert.doesNotMatch(liveBar, /if\s*\(\s*!text\s*\)\s*return\s+null/)
    assert.match(liveBar, /create-foot-stop/)
    assert.match(liveBar, /ProcessLiveLine/)
    assert.match(liveBar, /planItemLiveBarText/)
    assert.match(liveBar, /stickyLast/)
    assert.match(liveBar, /useStudioLlmLive/)
    assert.match(liveBar, /data-testid="create-plan-live-open"/)
    assert.match(liveBar, /onOpenChat/)
    assert.doesNotMatch(liveBar, /studio-create-plan-live-bar-text-inner/)
    assert.doesNotMatch(liveBar, /line-clamp/)
    assert.doesNotMatch(liveBar, /studio-create-plan-live-bar-dot/)

    assert.doesNotMatch(css, /\.studio-create-plan-live-bar-text\s*\{/)
    assert.doesNotMatch(css, /\.studio-create-plan-live-bar-text-inner\s*\{/)
    assert.doesNotMatch(css, /-webkit-line-clamp:\s*2[\s\S]*studio-create-plan-live-bar/)
    assert.doesNotMatch(
      css,
      /studio-create-plan-live-bar[\s\S]{0,400}calc\(var\(--plan-live-line\) \* 2\)/,
    )

    const barRule =
      css.match(/(?:^|\n)\.studio-create-plan-live-bar\s*\{([^}]*)\}/)?.[1] ??
      ''
    assert.match(barRule, /display:\s*flex/)
    assert.match(barRule, /align-items:\s*center/)
    assert.match(barRule, /flex-wrap:\s*nowrap/)

    const openRule =
      css.match(/(?:^|\n)\.studio-create-plan-live-bar-open\s*\{([^}]*)\}/)?.[1] ??
      ''
    assert.match(openRule, /flex:\s*1/)
    assert.match(openRule, /min-width:\s*0/)

    const slotAt = sheet.indexOf("'studio-create-composer-slot")
    assert.ok(slotAt >= 0)
    const band = sheet.slice(slotAt, slotAt + 1600)
    assert.match(band, /PlanLiveBar/)
    assert.match(band, /pickHintBand && chatBusy/)
    const liveAt = band.indexOf('PlanLiveBar')
    const hintAt = band.indexOf('create-plan-pick-hint')
    assert.ok(liveAt >= 0 && hintAt > liveAt, 'live bar above pick hint')

    assert.match(sheet, /hideComposer && chatBusy && !pickHintBand/)
    assert.match(sheet, /create-foot-stop/)
  })

  it('PlanLiveBar opens chat via onRequestPage(process) with isolated stop', () => {
    const liveBar = read('PlanLiveBar.tsx')
    const sheet = readFileSync(join(here, 'StudioCreateSheet.tsx'), 'utf8')

    assert.match(liveBar, /data-testid="create-plan-live-open"/)
    assert.match(liveBar, /onOpenChat/)
    assert.match(liveBar, /studio\.chat\.open/)

    const openClose = liveBar.indexOf('</button>', liveBar.indexOf('create-plan-live-open'))
    assert.ok(openClose >= 0, 'open chat button closes')
    const stopAt = liveBar.indexOf('create-foot-stop', openClose)
    assert.ok(stopAt > openClose, 'stop control is outside open chat button')
    assert.match(liveBar, /stopPropagation/)

    const liveMount = sheet.match(
      /pickHintBand && chatBusy \? \([\s\S]*?PlanLiveBar[\s\S]*?\) : null/,
    )
    assert.ok(liveMount, 'PlanLiveBar mount when pick hint band and chat busy')
    const block = liveMount![0]!
    assert.match(block, /onOpenChat/)
    assert.match(block, /onRequestPage\(\s*['"]process['"]\s*\)/)
    assert.doesNotMatch(
      block,
      /setCreatePage\(\s*['"]process['"]\s*\)/,
      'live bar must use onRequestPage so tab-back motion runs',
    )
  })

  it('idea page keeps a real composer: no pick-hint band, no open-chat duplicate', () => {
    const sheet = readFileSync(join(here, 'StudioCreateSheet.tsx'), 'utf8')
    const surfaces = readFileSync(
      join(here, '../../lib/studio/createSurfaces.ts'),
      'utf8',
    )

    assert.doesNotMatch(sheet, /ideaPickHint/)
    assert.doesNotMatch(sheet, /is-idea-return/)
    assert.doesNotMatch(sheet, /data-testid="create-idea-open-chat"/)
    assert.match(
      surfaces,
      /input\.page === 'process' \|\| input\.page === 'idea'\) return true/,
    )
    assert.match(sheet, /const pickHintBand = planPickHint/)
  })

  it('plan confirm stays on plan so PlanLiveBar remains visible', () => {
    const floors = readFileSync(join(here, 'view/useStudioPlanFloors.tsx'), 'utf8')
    const onConfirmAt = floors.indexOf('onConfirm={() => {')
    assert.ok(onConfirmAt >= 0, 'plan pin onConfirm present')
    const block = floors.slice(onConfirmAt, onConfirmAt + 700)
    assert.match(block, /confirmHostMake\(\)/)
    assert.doesNotMatch(
      block,
      /setCreatePage\(\s*['"]process['"]\s*\)/,
      'confirm must not jump to process (hides plan live bar)',
    )
  })
})
