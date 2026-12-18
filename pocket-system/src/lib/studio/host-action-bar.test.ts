import { readSettingsCss } from '../../../scripts/lib/read-settings-css.mjs'
import { readStudioCss, readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import { readComponentsCss } from '../../../scripts/lib/read-styles-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readStyleBundle } from '../../styles/styleBundle.ts'

const here = dirname(fileURLToPath(import.meta.url))

function read(rel: string) {
  return readFileSync(join(here, rel), 'utf8')
}

describe('host action bar', () => {
  const components = readComponentsCss()
  const studio = readStudioCss()
  const shell = readStyleBundle(join(here, '../../styles/shell-nav.css'))
  const settings = readSettingsCss()
  const hud = read('../../views/studio/StudioAskHud.tsx')
  const continueBar = read('../../views/studio/StudioContinueBar.tsx')
  const promptRow = read('../../views/studio/StudioMessageActionRow.tsx')
  const view = readStudioViewSource()
  const remember = read('../../components/RememberAskCard.tsx')
  const invite = read('../../components/FirstRunInvite.tsx')
  const planFoot = read('../../views/studio/createPlanFootSlot.tsx')

  it('stretches command buttons on the shared bar and keeps leftover dismiss links as text', () => {
    const bar = components.match(/\.host-action-bar \{[^}]+\}/)
    assert.ok(bar)
    assert.match(bar[0], /display:\s*flex/)
    assert.match(bar[0], /flex-wrap:\s*wrap/)
    assert.match(bar[0], /align-items:\s*stretch/)
    assert.match(
      components,
      /\.host-action-bar > \.btn,[\s\S]*?flex:\s*1 1 0/,
    )
    assert.match(
      components,
      /\.host-action-bar > \.btn,[\s\S]*?min-width:\s*min\(100%,\s*8\.5rem\)/,
    )
    assert.match(
      components,
      /\.host-action-bar > \.btn,[\s\S]*?min-height:\s*var\(--touch\)/,
    )
    assert.match(
      components,
      /\.host-action-bar > \.btn \{[^}]*padding:\s*0 var\(--space-4\)/,
    )
    assert.match(
      components,
      /\.host-action-bar > \.host-action-dismiss[\s\S]*?flex:\s*1 1 100%/,
    )
    assert.match(components, /\.host-action-dismiss \{/)
    assert.doesNotMatch(
      components.match(/\.host-action-dismiss \{[^}]+\}/)?.[0] ?? '',
      /border:\s*1px/,
    )
  })

  it('wraps long actions inside equal-height controls without clipping the menu', () => {
    const barButton = components.match(/\.host-action-bar > \.first-run-invite-chip \{[^}]+\}/)?.[0] ?? ''
    assert.match(barButton, /white-space: normal/)
    assert.match(barButton, /overflow-wrap: anywhere/)
    assert.match(studio, /\.studio-create-im-commands \{[^}]*align-items: stretch/)
    assert.match(studio, /\.studio-create-im-commands\.host-action-bar:not\(\.is-iterate-opener\) \{[^}]*grid-auto-columns: minmax\(0, 1fr\)/)
    assert.match(studio, /\.studio-idea-more-menu button \{[^}]*white-space: normal/)
  })

  it('keeps choice chips unstretched and hangs IM commands on the shared bar', () => {
    const ask = studio.match(/\.studio-ask-options \{[^}]+\}/)
    const cmds = studio.match(/\.studio-create-im-commands \{[^}]+\}/)
    const actionsBtn = studio.match(/\.studio-create-im-actions \.btn \{[^}]+\}/)
    const askBtn = studio.match(/\.studio-ask-options \.btn \{[^}]+\}/)
    assert.ok(ask)
    assert.ok(cmds)
    assert.ok(actionsBtn)
    assert.ok(askBtn)
    assert.doesNotMatch(ask[0], /flex:\s*1 1 0/)
    assert.doesNotMatch(cmds[0], /flex:\s*1 1 0/)
    assert.doesNotMatch(
      studio,
      /\.studio-ask-options\s+\.btn\s*\{[^}]*flex:\s*1/,
    )
    assert.doesNotMatch(
      studio,
      /\.studio-create-im-choice\s+\.btn\s*\{[^}]*flex:\s*1/,
    )
    assert.match(actionsBtn[0], /min-height:\s*var\(--touch\)/)
    assert.match(askBtn[0], /min-height:\s*var\(--touch\)/)
    assert.match(cmds[0], /min-height:\s*var\(--touch\)/)
    assert.match(view, /host-action-bar studio-create-im-commands/)
    assert.match(continueBar, /className="host-action-bar"/)
    assert.match(planFoot, /className="host-action-bar"/)
    assert.match(
      studio,
      /\.studio-create-im-commands > \.btn \{[^}]*border-radius:\s*10px/,
    )
    const quiet = studio.match(
      /\.studio-create-im-commands > \.btn:not\(\.btn-primary\) \{[^}]+\}/,
    )
    assert.ok(quiet)
    assert.match(quiet[0], /border-color:\s*var\(--glass-accent-edge\)/)
    assert.match(quiet[0], /background-color:\s*var\(--color-bg\)/)
    assert.match(quiet[0], /background-image:\s*none/)
    assert.match(quiet[0], /box-shadow:\s*none/)
    assert.doesNotMatch(quiet[0], /accent-dim|depth-primary|depth-sheen/)
  })

  it('uses the shared bar for pin offer, feedback, continue, and preview commands', () => {
    assert.match(hud, /function StudioHomeOfferRow/)
    const offerAt = hud.indexOf('export function StudioHomeOfferRow')
    const offer = hud.slice(offerAt, hud.indexOf('export function StudioAskOptions'))
    assert.match(offer, /className="host-action-bar"/)
    assert.doesNotMatch(offer, /host-action-dismiss/)
    const laterAt = offer.indexOf('{homeActions.laterLabel}')
    assert.ok(laterAt > 0)
    const laterTag = offer.slice(offer.lastIndexOf('<', laterAt), laterAt)
    assert.match(laterTag, /^<Button\b/)
    assert.match(laterTag, /variant="ghost"/)
    assert.match(offer, /homeActions\.addLabel \?/)
    assert.match(offer, /homeActions\.packLabel \?/)
    const feedbackAt = hud.indexOf('isFeedback && chips.length')
    const choiceAt = hud.indexOf('!isFeedback && (chips.length || showCustom)')
    assert.ok(feedbackAt > 0 && choiceAt > feedbackAt)
    const feedbackBlock = hud.slice(feedbackAt, choiceAt)
    assert.match(feedbackBlock, /host-action-bar/)
    assert.doesNotMatch(feedbackBlock, /studio-ask-options/)
    assert.match(
      hud.slice(choiceAt, hud.indexOf('{showReport ?', choiceAt)),
      /studio-ask-options/,
    )
    assert.match(continueBar, /className="host-action-bar"/)
    assert.doesNotMatch(continueBar, /studio-ask-options/)
    assert.doesNotMatch(continueBar, /host-action-dismiss/)
    assert.match(continueBar, /variant="ghost"/)
    assert.match(continueBar, /studio.continue.dismiss/)
    assert.match(promptRow, /StudioHomeOfferRow/)
    assert.match(promptRow, /PROMPT_ACTION_GOT_IT/)
    assert.match(
      promptRow,
      /gotIt && message\.actions\.length === 1[\s\S]*?if \(taken\) return null/,
    )
    assert.doesNotMatch(promptRow, /host-action-dismiss/)
    assert.match(view, /host-action-bar studio-create-im-commands/)
    assert.doesNotMatch(view, /data-testid="create-preview-commands"/)
    assert.doesNotMatch(view, /className="create-preview-commands"/)
    assert.match(view, /homeActions=\{previewCoversList \? undefined : homeActions\}/)
    assert.match(
      view,
      /!askPlacement && homeActions && !previewCoversList/,
    )
    assert.match(
      view,
      /promptPurpose === 'pin' \|\| prompt\?\.promptPurpose === 'tip'\s*\?\s*null/,
    )
    assert.match(view, /footHostedPromptId=\{createOpenPrompt\?\.id \?\? null\}/)
    const transcript = read('../../views/studio/StudioImTranscript.tsx')
    assert.match(transcript, /footHostedPromptId/)
    assert.match(
      transcript,
      /m\.kind === 'prompt' && m\.id === footHostedPromptId/,
    )
    assert.match(planFoot, /className="host-action-bar"/)
    assert.match(planFoot, /create-plan-confirm/)
    assert.match(planFoot, /create-plan-auto-make-ask/)
    assert.match(planFoot, /host-action-bar studio-create-auto-make-ask/)
    assert.match(planFoot, /studio.createPlan.autoMakeAsk/)
    assert.doesNotMatch(planFoot, /studio-create-auto-make-ask-text/)
    assert.match(planFoot, /studio.createPlan.start/)
    assert.doesNotMatch(planFoot, /dirty \? \(/)
    assert.doesNotMatch(planFoot, /create-plan-cancel/)
    assert.doesNotMatch(planFoot, /studio-create-plan-confirm/)
    assert.doesNotMatch(
      view,
      /data-testid="create-preview-commands"[\s\S]{0,80}studio-create-im-commands/,
    )
  })

  it('keeps already-equal host footers and hangs other decision rows on the shared bar', () => {
    assert.match(shell, /\.modal-actions \.btn \{[^}]*flex:\s*1 1 0/)
    assert.match(settings, /\.settings-auth-footer > \.btn \{[^}]*width:\s*100%/)
    assert.match(
      settings,
      /\.wallpaper-crop-bar-bottom \.btn \{[^}]*width:\s*100%/,
    )
    assert.match(
      shell,
      /\.user-feedback-actions-row \{[^}]*grid-template-columns:\s*repeat\(auto-fit/,
    )
    assert.match(
      shell,
      /\.modal\.pack-installer-checkin-modal \.modal-actions-end \.btn \{[^}]*min-width:\s*min\(100%,\s*8\.5rem\)/,
    )
    assert.match(remember, /host-action-bar remember-ask-card-actions/)
    const empty = read('../../components/PocketEmptyState.tsx')
    assert.match(empty, /host-action-bar empty-pocket-actions/)
    assert.match(invite, /host-action-bar first-run-invite-chips/)
    assert.match(invite, /host-action-dismiss first-run-invite-dismiss/)
    assert.match(
      hud,
      /className="host-action-dismiss"[\s\S]{0,200}studio.report.action/,
    )
  })
})
