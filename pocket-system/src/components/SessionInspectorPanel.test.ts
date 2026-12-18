import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { readSettingsViewSources } from '../views/settings/settingsViewSources.test.ts'

const panel = readFileSync(
  new URL('./SessionInspectorPanel.tsx', import.meta.url),
  'utf8',
)
const settingsView = readSettingsViewSources()
const settingsRegistry = readFileSync(
  new URL('../lib/settingsRegistry.ts', import.meta.url),
  'utf8',
)
const harness = readFileSync(
  new URL('../../plugins/harness-official/web/HarnessSettingsPanel.tsx', import.meta.url),
  'utf8',
)

describe('SessionInspectorPanel navigation', () => {
  it('opens a session as a pushed child, not an in-place accordion', () => {
    assert.match(panel, /mode: 'list' \| 'detail'/)
    assert.match(panel, /onOpenSession/)
    assert.match(panel, /SettingsNavRow/)
    assert.match(panel, /settings\.sessions\.about/)
    assert.doesNotMatch(panel, /settings\.page\.developer\.sessions/)
    assert.doesNotMatch(panel, /session-inspector-item/)
    assert.match(panel, /inspectorShouldCollapseFileBody/)
    assert.match(panel, /session-inspector-file-body/)
    assert.match(panel, /inspectorSessionListRows/)
    assert.match(panel, /settings\.sessions\.showDeleted/)
    assert.match(panel, /settings\.sessions\.hideDeleted/)
    assert.match(panel, /listFilter/)
    assert.match(panel, /deletedRows\.length === 0/)
    assert.doesNotMatch(panel, /<select/)
    assert.doesNotMatch(panel, /type="checkbox"/)
    assert.match(panel, /sessionAppTitle/)
    assert.match(panel, /requestOpenUserFeedback/)
    assert.match(panel, /source: 'session'/)
    assert.match(panel, /sessionId: row\.id/)
    assert.doesNotMatch(panel, /setSessionDetailsEnabled/)
    assert.doesNotMatch(panel, /reportSessionStat/)
    assert.doesNotMatch(panel, /buildSessionStatPayload/)
    assert.match(panel, /LlmTraceSection/)
    assert.match(panel, /readLlmTraceForInspector/)
    assert.match(panel, /llmTraceCandidateIds/)
    assert.match(panel, /collapseLlmTrace/)
    assert.match(panel, /settings\.sessions\.llmTrace\.collapseToCalls/)
    assert.match(panel, /settings\.sessions\.llmTrace\.emptyCollapsed/)
    assert.doesNotMatch(panel, /groomLlmTraces/)
    assert.match(panel, /formatLlmTraceCall/)
    assert.match(panel, /formatLlmTracePrefix/)
    assert.match(panel, /llmTraceHeadline/)
    assert.match(panel, /settings\.sessions\.field\.surface/)
    assert.match(panel, /settings\.sessions\.field\.harnessId/)
    assert.match(panel, /settings\.sessions\.field\.previewHostUsed/)
    assert.match(panel, /settings\.sessions\.field\.harnessTrail/)
    assert.match(panel, /settings\.sessions\.field\.harnessResolve/)
    assert.match(panel, /isWireFileToolResult/)
    assert.doesNotMatch(panel, /JSON\.stringify\(call\.payload/)
    assert.doesNotMatch(panel, /JSON\.stringify\(projected\.prefix/)
  })

  it('marks deleted apps in harness session archives with the same label helper', () => {
    assert.match(harness, /harnessSessionTitle/)
    assert.match(harness, /inspectorAppPresence/)
    assert.match(harness, /formatInspectorAppLabel/)
    assert.match(harness, /listApps/)
  })

  it('parents the detail page under the sessions list', () => {
    assert.match(settingsRegistry, /route\('developer-session', 'developer-sessions'/)
    assert.match(
      settingsView,
      /openSettingsPage\('developer-session'[\s\S]*sessionId/,
    )
    assert.match(settingsView, /mode="detail"/)
    assert.match(settingsView, /mode="list"/)
  })
})
