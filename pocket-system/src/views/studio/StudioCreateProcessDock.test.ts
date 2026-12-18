import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readStudioCss } from '../../../scripts/lib/read-studio-source.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const sheet = readFileSync(join(here, 'StudioCreateSheet.tsx'), 'utf8')
const processTechnicalLog = readFileSync(
  join(here, 'StudioProcessTechnicalLog.tsx'),
  'utf8',
)
const strip = readFileSync(
  join(here, '../../components/AgentCompanionChrome.tsx'),
  'utf8',
)
const activate = readFileSync(join(here, '../../light-app/activate.tsx'), 'utf8')
const pages = readFileSync(join(here, '../../light-app/pages.tsx'), 'utf8')
const studioCss = readStudioCss()

describe('create pages come from the plugin seat', () => {
  it('has no process dock under the composer', () => {
    assert.equal(existsSync(join(here, 'StudioCreateProcessDock.tsx')), false)
    assert.doesNotMatch(sheet, /StudioCreateProcessDock/)
    assert.doesNotMatch(sheet, /create-process-dock/)
    const foot = sheet.slice(sheet.indexOf('className="studio-create-sheet-foot"'))
    assert.match(foot, /StudioComposer/)
    assert.ok(foot.indexOf('{actionBar}') < foot.indexOf('StudioComposer'))
    assert.ok(foot.indexOf('create-plan-foot-actions') < foot.indexOf('StudioComposer'))
    assert.doesNotMatch(
      foot.slice(foot.indexOf('<StudioComposer')),
      /<button/,
    )
  })

  it('shows idea, plan, and preview as context-sheet peer faces', () => {
    assert.doesNotMatch(activate, /LightAppRunPage/)
    assert.doesNotMatch(sheet, /ContextSheetSegment/)
    assert.match(sheet, /getCompanionPageBody\(LIGHT_APP_PAGE\.idea\)/)
    assert.match(sheet, /getCompanionPageBody\(LIGHT_APP_PAGE\.plan\)/)
    assert.match(sheet, /getCompanionPageBody\(LIGHT_APP_PAGE\.preview\)/)
    assert.match(sheet, /studio-create-peer-page/)
    assert.match(pages, /data-testid="create-idea-page"/)
    assert.match(pages, /data-testid="create-plan-page"/)
    assert.match(pages, /data-testid="create-preview-page"/)
    assert.match(activate, /isCreateContextSheetPeerStage/)
    assert.match(activate, /floors\.onRequestPage/)
    assert.doesNotMatch(sheet, /agentCompanionApi\.enter/)
    assert.doesNotMatch(sheet, /registerCompanionPageBody/)
    // The sheet renders registered face bodies; it must not import the plugin.
    assert.doesNotMatch(sheet, /light-app\/pages/)
  })

  it('process chat uses one bounded scrollport under peer-page floor rules', () => {
    assert.match(sheet, /studio-create-peer-page is-process-page/)
    assert.match(sheet, /studio-create-process-scroll/)
    assert.match(processTechnicalLog, /studio-create-process-technical/)
    assert.match(
      studioCss,
      /\.studio-create-peer-page\.is-process-page\s+\.studio-create-process-floor\s*\{[^}]*min-height:\s*0/s,
    )
    assert.match(
      studioCss,
      /\.studio-create-peer-page\.is-process-page\s+\.studio-create-process-floor\s*\{[^}]*overflow:\s*hidden/s,
    )
    assert.match(
      studioCss,
      /\.studio-create-process-scroll\s*\{[^}]*overflow:\s*auto/s,
    )
    const technical = studioCss.match(
      /details\.studio-create-process-technical\s*\{([^}]*)\}/,
    )
    assert.ok(technical, 'technical log details rule')
    assert.match(technical[1], /display:\s*block/)
    assert.doesNotMatch(technical[1], /display:\s*flex/)
    assert.doesNotMatch(technical[1], /display:\s*grid/)
    // Thin path: layout still hung on the dead .studio-create-page class.
    assert.doesNotMatch(
      studioCss,
      /\.studio-create-page\.is-process-page\s+\.studio-create-process-floor/,
    )
  })

  it('renders tabs and steps only from visible quick commands', () => {
    assert.match(strip, /listVisible\(\)/)
    assert.match(strip, /data-from-quick-commands="1"/)
    assert.match(strip, /if \(commands\.length === 0\) return null/)
    assert.match(activate, /light-app-open-chat/)
    assert.match(activate, /light-app-open-make/)
    assert.match(activate, /LIGHT_APP_TAB_IDS/)
    assert.match(activate, /LIGHT_APP_STEP_IDS/)
    assert.match(activate, /light-app-open-idea/)
    assert.match(activate, /light-app-open-plan/)
    assert.match(activate, /light-app-open-preview/)
    assert.match(activate, /light-app-open-run/)
    assert.match(strip, /onActivate/)
    assert.match(activate, /onActivate: \(\) => host\.openRun\(\)/)
    assert.match(activate, /quickCommandsApi\.contribute\(\s*LIGHT_APP_OWNER/)
    assert.doesNotMatch(activate, /setVisible\(/)
  })

  it('keeps plan visible on the sheet while making is on the chat page only', () => {
    assert.match(sheet, /showMakingStage = processOnStage && page === 'process'/)
    assert.match(sheet, /hidden=\{page !== 'plan'\}/)
    assert.match(sheet, /getCompanionPageBody\(LIGHT_APP_PAGE\.plan\)/)
    const planPeer = sheet.slice(sheet.indexOf('is-plan-page'))
    assert.match(planPeer, /getCompanionPageBody\(LIGHT_APP_PAGE\.plan\)/)
    assert.doesNotMatch(planPeer, /CreateWorkStage/)
  })
})
