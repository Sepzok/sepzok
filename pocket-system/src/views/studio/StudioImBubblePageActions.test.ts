import { readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const strip = readFileSync(
  join(here, '../../components/AgentCompanionChrome.tsx'),
  'utf8',
)
const icons = readFileSync(join(here, '../../light-app/icons.tsx'), 'utf8')
const activate = readFileSync(join(here, '../../light-app/activate.tsx'), 'utf8')
const view = readStudioViewSource()
const transcript = readFileSync(join(here, 'StudioImTranscript.tsx'), 'utf8')

describe('create tabs and steps come from the command strip', () => {
  it('renders only the visible quick-command keys, with registered icons', () => {
    assert.match(strip, /listVisible\(\)/)
    assert.match(strip, /data-from-quick-commands="1"/)
    assert.match(strip, /data-command-id/)
    assert.match(strip, /if \(commands\.length === 0\) return null/)
    assert.match(strip, /getCommandChrome\(cmd\.id\)/)
    // Steps show their number; tabs and the head action show the registered icon.
    assert.match(strip, /\) : \(\s*icon\s*\)/)
    assert.match(strip, /glass-steps__num/)
    assert.match(activate, /registerCommandChrome\('light-app-open-idea'/)
    assert.match(icons, /function IdeaPageIcon/)
    assert.match(icons, /function PlanPageIcon/)
    assert.match(icons, /function PreviewPageIcon/)
    assert.match(icons, /function RunPageIcon/)
  })

  it('mounts the tabs in the head and the steps under it, never in the foot', () => {
    assert.doesNotMatch(view, /createPageActionsPreferFoot/)
    assert.doesNotMatch(view, /const createPageActions = \{/)
    assert.doesNotMatch(view, /pageActions=\{/)
    assert.doesNotMatch(transcript, /pageActionAnchorId/)
    assert.doesNotMatch(transcript, /StudioImBubblePageActions/)
    assert.doesNotMatch(transcript, /placement="bubble"/)
    assert.match(transcript, /isAssistantChatFace/)
    const sheet = readFileSync(join(here, 'StudioCreateSheet.tsx'), 'utf8')
    assert.match(sheet, /<AgentCompanionCommandStrip placement="tabs" \/>/)
    assert.match(
      sheet,
      /toolbar=\{<AgentCompanionCommandStrip placement="steps" \/>\}/,
    )
    assert.doesNotMatch(sheet, /placement="foot"/)
    assert.ok(
      sheet.indexOf('placement="tabs"') < sheet.indexOf('foot={'),
      'tabs live in the head, before the foot',
    )
    // Each strip shows only its own tier.
    assert.match(strip, /tier\s*\?\s*visible\.filter/)
    assert.match(strip, /\(cmd\.tier \?\? 'tab'\) === tier/)
    assert.equal(existsSync(join(here, 'StudioImBubblePageActions.tsx')), false)
  })

  it('does not mount a second command dock', () => {
    assert.equal(existsSync(join(here, 'StudioCreateProcessDock.tsx')), false)
    const sheet = readFileSync(join(here, 'StudioCreateSheet.tsx'), 'utf8')
    assert.doesNotMatch(sheet, /StudioCreateProcessDock/)
  })

  it('styles tabs, steps and the run key with the glass roles', () => {
    const css = readFileSync(join(here, '../../light-app/light-app.css'), 'utf8')
    // Roles come from the glass primitives; this file only resets the keys.
    assert.match(strip, /placement === 'tabs'\) return 'glass-seg'/)
    assert.match(strip, /placement === 'steps'\) return 'glass-steps'/)
    assert.match(strip, /placement === 'head' \? 'glass-ghost'/)
    assert.match(
      css,
      /\.sepzok-companion-commands\.is-tabs > \.sepzok-companion-key,[\s\S]*?overflow:\s*visible/,
    )
    // Touch height: the tap area is extended to at least 40px.
    assert.match(css, /\.is-tabs > \.sepzok-companion-key::before,[\s\S]*?inset:\s*-3px 0/)
    assert.match(
      css,
      /\.sepzok-companion-commands\.is-head > \.sepzok-companion-key\.glass-ghost \{[\s\S]*?border-radius:\s*var\(--glass-radius-pill\)/,
    )
    // Run is never a step, and nothing here is a filled accent key any more.
    assert.doesNotMatch(css, /\.is-steps \.sepzok-companion-key\[data-command-id='light-app-open-run'\]/)
    assert.doesNotMatch(css, /\.is-(?:tabs|steps)[\s\S]{0,400}border-radius:\s*999px/)
  })

  it('keeps the shared foot segment for other packages, not stadium pills', () => {
    const css = readFileSync(join(here, '../../light-app/light-app.css'), 'utf8')
    assert.match(
      css,
      /(?:^|\n)\.studio-im-bubble-page-actions \{[\s\S]*?border-radius:\s*12px/,
    )
    assert.doesNotMatch(
      css,
      /\.studio-im-bubble-page-actions[\s\S]{0,400}border-radius:\s*999px/,
    )
    assert.match(
      css,
      /\.studio-im-bubble-page-actions \.studio-create-open-idea,[\s\S]*?border-radius:\s*10px/,
    )
    assert.match(
      css,
      /\.studio-im-bubble-page-actions \.studio-create-open-idea,[\s\S]*?min-height:\s*(?:4[4-9]|5\d)px/,
    )
  })
})
