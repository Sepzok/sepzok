import { useCallback, useEffect, useState } from 'react'
import { listApps } from '../lib/db'
import { recordAndKeepMessage } from '../lib/diagnostics/userFacingError.ts'
import { listIssues } from '../lib/diagnostics/issueJournal'
import { listHarnessSessions } from '../lib/harness/store'
import { useT } from '../lib/i18n/react'
import { formatCostCny, formatSessionUsageLine } from '../lib/llm/cost'
import { formatTokenCount } from '../lib/formatTokenCount'
import {
  collapseLlmTrace,
  isLlmTraceEnabled,
  isWireFileToolResult,
  projectCalls,
  readLlmTraceForInspector,
  subscribeLlmTrace,
  type LlmTraceSidecar,
} from '../lib/llm/agentEventLog'
import {
  formatLlmTraceCall,
  formatLlmTracePrefix,
  type LlmTraceCallView,
  type LlmTraceFold,
} from '../lib/llm/llmTraceView'
import {
  collectSessionInspectorRows,
  llmTraceCandidateIds,
  formatCacheHitRate,
  formatInspectorSessionTitle,
  inspectorProviderLabel,
  inspectorSessionListRows,
  inspectorShouldCollapseFileBody,
  recordedSessionId,
  sumInspectorUsage,
  type InspectorSessionListFilter,
  type SessionInspectorRow,
} from '../lib/llm/sessionInspector'
import type {
  InspectorMessage,
  SessionErrorEntry,
  SessionStopReason,
} from '../lib/llm/sessionDiagnostics'
import { loadSettings } from '../lib/settings'
import type { TokenUsage } from '../types'
import { requestOpenUserFeedback } from '../lib/diagnostics/screenshotFeedback'
import { Button } from './Button'
import { SettingsActionRow } from './SettingsActionRow'
import { SettingsGroup } from './SettingsGroup'
import { SettingsNavRow } from './SettingsNavRow'

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString()
  } catch {
    return String(ts)
  }
}

function statusLabel(
  status: SessionInspectorRow['status'],
  t: (key: string) => string,
): string {
  if (status === 'current') return t('settings.sessions.status.current')
  if (status === 'completed') return t('settings.sessions.status.completed')
  return t('settings.sessions.status.archived')
}

function sourceLabel(
  source: SessionInspectorRow['source'],
  t: (key: string) => string,
): string {
  return source === 'ai-chat'
    ? t('settings.sessions.source.aiChat')
    : t('settings.sessions.source.studio')
}

function stopLabel(
  reason: SessionStopReason | undefined,
  t: (key: string) => string,
): string {
  if (!reason) return t('settings.sessions.stop.none')
  return t(`settings.sessions.stop.${reason}`)
}

function kindLabel(
  message: InspectorMessage,
  t: (key: string) => string,
): string {
  const kind = message.kind || (message.role === 'user' ? 'chat' : message.role)
  const key = `settings.sessions.kind.${kind}`
  const labeled = t(key)
  return labeled === key ? `${message.role}${kind ? ` · ${kind}` : ''}` : labeled
}

function errorSourceLabel(
  source: SessionErrorEntry['source'],
  t: (key: string) => string,
): string {
  return t(`settings.sessions.errorSource.${source}`)
}

function cacheLine(
  usage: TokenUsage | undefined,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  if (!usage) return t('settings.sessions.cacheNone')
  const rate = formatCacheHitRate(usage)
  if (rate === null) return t('settings.sessions.cacheNone')
  return t('settings.sessions.cache', {
    hit: formatTokenCount(usage.cacheHitTokens ?? 0),
    miss: formatTokenCount(usage.cacheMissTokens ?? 0),
    rate,
  })
}

function sessionAppTitle(
  row: SessionInspectorRow,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  return formatInspectorSessionTitle(
    { appDeleted: row.appDeleted, appName: row.appName },
    row.title,
    t,
  )
}

function sessionListPreview(
  row: SessionInspectorRow,
  providers: Array<{ id: string; name: string }>,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  const stop = row.diagnostics?.stop
  return [
    statusLabel(row.status, t),
    stop ? stopLabel(stop.reason, t) : null,
    row.errorCount > 0
      ? t('settings.sessions.errors.count', { count: row.errorCount })
      : null,
    inspectorProviderLabel(row.providerId, providers) ||
      t('settings.sessions.modelNone'),
    recordedSessionId(row.model) || t('settings.sessions.modelNone'),
    row.usage
      ? formatSessionUsageLine(row.usage)
      : t('settings.sessions.usageNone'),
    formatTime(row.updatedAt),
  ]
    .filter(Boolean)
    .join(' · ')
}

function Field({
  label,
  value,
  wide,
}: {
  label: string
  value: string
  wide?: boolean
}) {
  return (
    <div className={wide ? 'session-inspector-grid-full' : undefined}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

function llmTraceKindLabel(
  kind: LlmTraceCallView['kind'] | string,
  t: (key: string) => string,
): string {
  if (kind === 'llm_request') return t('settings.sessions.llmTrace.kind.request')
  if (kind === 'llm_response') return t('settings.sessions.llmTrace.kind.response')
  if (kind === 'llm_error') return t('settings.sessions.llmTrace.kind.error')
  if (kind === 'tool_result') return t('settings.sessions.llmTrace.kind.fileWire')
  return kind
}

function llmTraceHeadline(
  view: LlmTraceCallView,
  t: (key: string, params?: { [key: string]: string | number }) => string,
): string {
  const bits = [llmTraceKindLabel(view.kind, t), formatTime(view.at)]
  if (view.turn != null) {
    bits.push(t('settings.sessions.llmTrace.turn', { turn: view.turn }))
  }
  if (view.messageCount != null) {
    bits.push(
      t('settings.sessions.llmTrace.messageCount', { count: view.messageCount }),
    )
  }
  if (view.reusedPrefix) bits.push(t('settings.sessions.llmTrace.reusedPrefix'))
  if (view.finishReason) bits.push(view.finishReason)
  if (view.toolCount != null) {
    bits.push(t('settings.sessions.llmTrace.toolCount', { count: view.toolCount }))
  }
  if (view.errorText) bits.push(view.errorText)
  return bits.filter(Boolean).join(' · ')
}

function TraceFold({
  fold,
  t,
}: {
  fold: LlmTraceFold
  t: (key: string) => string
}) {
  return (
    <details className="session-inspector-file-body">
      <summary className="session-inspector-file-body-summary">
        <span>{t(fold.labelKey)}</span>
      </summary>
      <pre className="session-inspector-detail">{fold.text}</pre>
    </details>
  )
}

function InspectorDetail({
  text,
  collapseLabel,
  toolName,
}: {
  text: string
  collapseLabel: string
  toolName?: string
}) {
  if (!inspectorShouldCollapseFileBody(text, toolName)) {
    return <pre className="session-inspector-detail">{text}</pre>
  }
  return (
    <details className="session-inspector-file-body">
      <summary className="session-inspector-file-body-summary">
        <span>{collapseLabel}</span>
      </summary>
      <pre className="session-inspector-detail">{text}</pre>
    </details>
  )
}

function LlmTraceSection({
  sessionId,
  candidateIds,
}: {
  sessionId: string
  candidateIds: readonly string[]
}) {
  const t = useT()
  const [sidecar, setSidecar] = useState<LlmTraceSidecar | null | undefined>(
    undefined,
  )
  const [showEvents, setShowEvents] = useState(false)
  const idsKey = candidateIds.join('\0')

  const reload = useCallback(async () => {
    const ids = idsKey ? idsKey.split('\0') : [sessionId]
    setSidecar(await readLlmTraceForInspector(ids))
  }, [idsKey, sessionId])

  useEffect(() => {
    void reload()
    return subscribeLlmTrace(() => {
      void reload()
    })
  }, [reload])

  if (sidecar === undefined) return null
  if (!sidecar) {
    return (
      <div className="session-inspector-transcript">
        <span className="session-inspector-transcript-label">
          {t('settings.sessions.llmTrace.title')}
        </span>
        <p className="settings-section-preview">
          {isLlmTraceEnabled()
            ? t('settings.sessions.llmTrace.emptyCollapsed')
            : t('settings.sessions.llmTrace.emptyOff')}
        </p>
      </div>
    )
  }

  const projected = projectCalls(sidecar)
  const prefixText = formatLlmTracePrefix(projected.prefix)
  return (
    <div className="session-inspector-transcript">
      <span className="session-inspector-transcript-label">
        {t('settings.sessions.llmTrace.title')}
      </span>
      {projected.prefix ? (
        <details className="session-inspector-file-body">
          <summary className="session-inspector-file-body-summary">
            <span>{t('settings.sessions.llmTrace.prefix')}</span>
          </summary>
          <pre className="session-inspector-detail">{prefixText}</pre>
        </details>
      ) : null}
      <ol className="session-inspector-turns">
        {projected.calls.map((call) => {
          const view = formatLlmTraceCall(call)
          return (
            <li key={`${sessionId}-llm-${call.seq}`}>
              <span className="session-inspector-role">
                {llmTraceHeadline(view, t)}
              </span>
              {view.folds.map((fold) => (
                <TraceFold key={fold.id} fold={fold} t={t} />
              ))}
            </li>
          )
        })}
      </ol>
      {sidecar.detailLevel === 'events' ? (
        <>
          <Button
            variant="ghost"
            onClick={() => setShowEvents((open) => !open)}
          >
            {showEvents
              ? t('settings.sessions.llmTrace.hideEvents')
              : t('settings.sessions.llmTrace.showEvents')}
          </Button>
          {showEvents ? (
            <ol className="session-inspector-turns">
              {sidecar.events.map((event) => {
                if (
                  event.kind === 'llm_request' ||
                  event.kind === 'llm_response' ||
                  event.kind === 'llm_error' ||
                  isWireFileToolResult(event)
                ) {
                  const view = formatLlmTraceCall({
                    seq: event.seq,
                    at: event.at,
                    kind:
                      event.kind === 'llm_request' ||
                      event.kind === 'llm_response' ||
                      event.kind === 'llm_error'
                        ? event.kind
                        : 'tool_result',
                    payload: event.payload,
                  })
                  return (
                    <li key={`${sessionId}-ev-${event.seq}`}>
                      <span className="session-inspector-role">
                        {llmTraceHeadline(view, t)}
                      </span>
                      {view.folds.map((fold) => (
                        <TraceFold key={fold.id} fold={fold} t={t} />
                      ))}
                    </li>
                  )
                }
                return (
                  <li key={`${sessionId}-ev-${event.seq}`}>
                    <span className="session-inspector-role">
                      {event.kind} · {formatTime(event.at)}
                    </span>
                    <details className="session-inspector-file-body">
                      <summary className="session-inspector-file-body-summary">
                        <span>{t('settings.sessions.llmTrace.fold.payload')}</span>
                      </summary>
                      <pre className="session-inspector-detail">
                        {JSON.stringify(event.payload, null, 2)}
                      </pre>
                    </details>
                  </li>
                )
              })}
            </ol>
          ) : null}
          <Button
            variant="ghost"
            onClick={() => {
              void collapseLlmTrace(sidecar.sessionId, 'calls').then(() => reload())
            }}
          >
            {t('settings.sessions.llmTrace.collapseToCalls')}
          </Button>
        </>
      ) : (
        <Button
          variant="ghost"
          onClick={() => {
            void collapseLlmTrace(sidecar.sessionId, 'session').then(() => reload())
          }}
        >
          {t('settings.sessions.llmTrace.collapseToSession')}
        </Button>
      )}
    </div>
  )
}

function SessionDetailBody({
  row,
  providers,
  sameAppSessionIds,
}: {
  row: SessionInspectorRow
  providers: Array<{ id: string; name: string }>
  sameAppSessionIds: readonly string[]
}) {
  const t = useT()
  const stop = row.diagnostics?.stop
  const errors = row.diagnostics?.errors || []
  const ask = row.pendingAsk || row.diagnostics?.lastAsk
  const pending = row.pendingContinue
  return (
    <div className="session-inspector-body">
      <SettingsGroup>
        <SettingsActionRow
          title={t('settings.userFeedback.navTitle')}
          preview={t('settings.sessions.sendHint')}
          onClick={() =>
            requestOpenUserFeedback({ source: 'session', sessionId: row.id })
          }
        />
      </SettingsGroup>
      <dl className="session-inspector-grid">
        <Field
          label={t('settings.sessions.field.app')}
          value={sessionAppTitle(row, t)}
        />
        <Field
          label={t('settings.sessions.field.source')}
          value={sourceLabel(row.source, t)}
        />
        <Field
          label={t('settings.sessions.field.status')}
          value={statusLabel(row.status, t)}
        />
        <Field
          label={t('settings.sessions.field.stop')}
          value={stopLabel(stop?.reason, t)}
        />
        <Field
          label={t('settings.sessions.field.model')}
          value={
            row.models?.length
              ? row.models.join(', ')
              : recordedSessionId(row.model) ||
                t('settings.sessions.modelNone')
          }
        />
        <Field
          label={t('settings.sessions.field.provider')}
          value={
            inspectorProviderLabel(row.providerId, providers) ||
            t('settings.sessions.modelNone')
          }
        />
        <Field
          label={t('settings.sessions.field.messages')}
          value={String(row.messageCount)}
        />
        <Field
          label={t('settings.sessions.field.sessionId')}
          value={row.id}
        />
        <Field
          label={t('settings.sessions.field.created')}
          value={formatTime(row.createdAt)}
        />
        <Field
          label={t('settings.sessions.field.updated')}
          value={formatTime(row.updatedAt)}
        />
        <Field
          wide
          label={t('settings.sessions.field.usage')}
          value={
            row.usage
              ? formatSessionUsageLine(row.usage)
              : t('settings.sessions.usageNone')
          }
        />
        <Field
          wide
          label={t('settings.sessions.field.cache')}
          value={cacheLine(row.usage, t)}
        />
        {row.taskBrief ? (
          <Field
            wide
            label={t('settings.sessions.field.taskBrief')}
            value={row.taskBrief}
          />
        ) : null}
        {stop?.message ? (
          <Field
            wide
            label={t('settings.sessions.field.stopMessage')}
            value={stop.message}
          />
        ) : null}
        {stop?.detail ? (
          <Field
            wide
            label={t('settings.sessions.field.stopDetail')}
            value={stop.detail}
          />
        ) : null}
        {pending ? (
          <Field
            wide
            label={t('settings.sessions.field.continue')}
            value={[
              stopLabel(pending.reason, t),
              pending.lastAssistant,
              pending.lastUserPrompt
                ? t('settings.sessions.continue.goal', {
                    goal: pending.lastUserPrompt,
                  })
                : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          />
        ) : null}
        {ask?.question ? (
          <Field
            wide
            label={t('settings.sessions.field.ask')}
            value={[
              ask.purpose
                ? t(`settings.sessions.askPurpose.${ask.purpose}`)
                : '',
              ask.question,
              ask.options?.length
                ? t('settings.sessions.ask.options', {
                    options: ask.options.join(' / '),
                  })
                : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          />
        ) : null}
        {row.diagnostics?.harness ? (
          <>
            <Field
              label={t('settings.sessions.field.surface')}
              value={row.diagnostics.harness.surface}
            />
            <Field
              label={t('settings.sessions.field.surfaceReason')}
              value={row.diagnostics.harness.reason}
            />
            <Field
              label={t('settings.sessions.field.harnessId')}
              value={row.diagnostics.harness.harnessId}
            />
            <Field
              label={t('settings.sessions.field.harnessWorkspace')}
              value={row.diagnostics.harness.workspace}
            />
            <Field
              label={t('settings.sessions.field.harnessDomain')}
              value={row.diagnostics.harness.domain}
            />
            <Field
              label={t('settings.sessions.field.studioMode')}
              value={row.diagnostics.harness.studioMode}
            />
            <Field
              label={t('settings.sessions.field.requirePreview')}
              value={String(row.diagnostics.harness.requirePreview)}
            />
            <Field
              label={t('settings.sessions.field.requireTests')}
              value={row.diagnostics.harness.requireTests}
            />
            <Field
              label={t('settings.sessions.field.previewHost')}
              value={row.diagnostics.harness.previewHost}
            />
            <Field
              label={t('settings.sessions.field.previewHostUsed')}
              value={row.diagnostics.harness.previewHostUsed || '—'}
            />
            <Field
              label={t('settings.sessions.field.harnessPinned')}
              value={String(row.diagnostics.harness.pinned)}
            />
            <Field
              label={t('settings.sessions.field.harnessResolve')}
              value={
                row.diagnostics.harness.resolveOk === false
                  ? row.diagnostics.harness.resolveReason || 'fail'
                  : 'ok'
              }
            />
            <Field
              wide
              label={t('settings.sessions.field.harnessTools')}
              value={row.diagnostics.harness.tools.join(', ')}
            />
            {row.diagnostics.harness.trail.length ? (
              <Field
                wide
                label={t('settings.sessions.field.harnessTrail')}
                value={row.diagnostics.harness.trail
                  .map(
                    (rowTrail) =>
                      `${rowTrail.surface}@${rowTrail.harnessId} (${rowTrail.reason})`,
                  )
                  .join(' → ')}
              />
            ) : null}
          </>
        ) : null}
      </dl>
      <LlmTraceSection
        sessionId={row.id}
        candidateIds={llmTraceCandidateIds(row, sameAppSessionIds)}
      />
      <div className="session-inspector-errors">
        <span className="session-inspector-transcript-label">
          {t('settings.sessions.errors')}
        </span>
        {errors.length === 0 ? (
          <p className="settings-section-preview">{t('settings.sessions.errors.none')}</p>
        ) : (
          <ol className="session-inspector-error-list">
            {errors.map((entry, i) => (
              <li key={`${row.id}-err-${i}-${entry.at}`}>
                <span className="session-inspector-role">
                  {errorSourceLabel(entry.source, t)}
                  {entry.at ? ` · ${formatTime(entry.at)}` : ''}
                  {entry.toolName ? ` · ${entry.toolName}` : ''}
                </span>
                <span>{entry.text}</span>
                {entry.raw ? (
                  <InspectorDetail
                    text={entry.raw}
                    toolName={entry.toolName}
                    collapseLabel={t('settings.sessions.fileBody')}
                  />
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </div>
      <div className="session-inspector-transcript">
        <span className="session-inspector-transcript-label">
          {t('settings.sessions.transcript')}
        </span>
        {row.messages.length === 0 ? (
          <p className="settings-section-preview">{t('settings.sessions.transcriptEmpty')}</p>
        ) : (
          <ol className="session-inspector-turns">
            {row.messages.map((m, i) => (
              <li
                key={`${row.id}-${i}`}
                className={m.error ? 'session-inspector-turn-error' : undefined}
              >
                <span className="session-inspector-role">
                  {kindLabel(m, t)}
                  {m.createdAt ? ` · ${formatTime(m.createdAt)}` : ''}
                </span>
                <span>{m.content}</span>
                {m.askOptions?.length ? (
                  <span className="settings-section-preview">
                    {t('settings.sessions.ask.options', {
                      options: m.askOptions.join(' / '),
                    })}
                  </span>
                ) : null}
                {m.detail ? (
                  <InspectorDetail
                    text={m.detail}
                    collapseLabel={t('settings.sessions.fileBody')}
                  />
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  )
}

export function SessionInspectorPanel({
  mode,
  sessionId,
  onOpenSession,
}: {
  mode: 'list' | 'detail'
  sessionId?: string
  onOpenSession?: (id: string, title: string) => void
}) {
  const t = useT()
  const [rows, setRows] = useState<SessionInspectorRow[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [listFilter, setListFilter] = useState<InspectorSessionListFilter>(
    'active',
  )
  const [providers, setProviders] = useState<
    Array<{ id: string; name: string }>
  >([])

  const reload = useCallback(async () => {
    const [apps, sessions] = await Promise.all([
      listApps(),
      listHarnessSessions(),
    ])
    let issues: ReturnType<typeof listIssues> = []
    try {
      issues = listIssues()
    } catch {
      issues = []
    }
    setRows(collectSessionInspectorRows({ apps, sessions, issues }))
    try {
      setProviders(loadSettings().providers || [])
    } catch {
      setProviders([])
    }
    setLoaded(true)
  }, [])

  useEffect(() => {
    void reload().catch((err) => {
      setError(
        recordAndKeepMessage(err, '', { kind: 'host', tags: ['session-inspector'] }),
      )
      setLoaded(true)
    })
  }, [reload])

  const visibleRows = inspectorSessionListRows(rows, listFilter)
  const deletedRows = inspectorSessionListRows(rows, 'deleted')
  const total = sumInspectorUsage(visibleRows)
  const totalRate = total ? formatCacheHitRate(total) : null
  const totalErrors = visibleRows.reduce((sum, row) => sum + row.errorCount, 0)
  const listEmpty = visibleRows.length === 0
  const noSessions = rows.length === 0

  if (mode === 'detail') {
    const row = sessionId
      ? rows.find((item) => item.id === sessionId) ||
        rows.find((item) => `live:${item.appId}` === sessionId)
      : undefined
    const sameAppSessionIds = row
      ? rows.filter((item) => item.appId === row.appId).map((item) => item.id)
      : []
    return (
      <div className="settings-stack session-inspector">
        {error ? <p className="field-error">{error}</p> : null}
        {row ? (
          <SessionDetailBody
            row={row}
            providers={providers}
            sameAppSessionIds={sameAppSessionIds}
          />
        ) : loaded ? (
          <SettingsGroup footer={t('settings.sessions.empty')} />
        ) : null}
      </div>
    )
  }

  return (
    <div className="settings-stack session-inspector">
      <SettingsGroup
        title={t('settings.sessions.about')}
        hint={t('settings.sessions.hint')}
      />
      {error ? <p className="field-error">{error}</p> : null}
      {noSessions ? (
        loaded ? (
          <SettingsGroup footer={t('settings.sessions.empty')} />
        ) : null
      ) : (
        <>
          <div className="settings-group-card session-inspector-summary-card">
            <strong>
              {t('settings.sessions.summary', {
                count: visibleRows.length,
                total: formatTokenCount(total?.totalTokens ?? 0),
              })}
            </strong>
            {totalRate ? (
              <span className="settings-section-preview">
                {t('settings.sessions.summaryCache', { rate: totalRate })}
              </span>
            ) : null}
            {total?.costCny !== undefined ? (
              <span className="settings-section-preview">
                {t('settings.sessions.summaryCost', {
                  cost: formatCostCny(total.costCny),
                })}
              </span>
            ) : null}
            {totalErrors > 0 ? (
              <span className="session-inspector-error-count">
                {t('settings.sessions.summaryErrors', { count: totalErrors })}
              </span>
            ) : null}
          </div>
          <SettingsGroup
            title={
              listFilter === 'deleted'
                ? t('settings.sessions.showDeleted')
                : undefined
            }
            footer={
              listEmpty
                ? listFilter === 'deleted'
                  ? t('settings.sessions.emptyDeleted')
                  : deletedRows.length === 0
                    ? t('settings.sessions.empty')
                    : undefined
                : undefined
            }
          >
            {listFilter === 'deleted' ? (
              <SettingsNavRow
                title={t('settings.sessions.hideDeleted')}
                onClick={() => setListFilter('active')}
              />
            ) : null}
            {visibleRows.map((row) => {
              const title = sessionAppTitle(row, t)
              return (
                <SettingsNavRow
                  key={row.id}
                  title={title}
                  preview={sessionListPreview(row, providers, t)}
                  onClick={() => onOpenSession?.(row.id, title)}
                />
              )
            })}
            {listFilter === 'active' && deletedRows.length > 0 ? (
              <SettingsNavRow
                title={t('settings.sessions.showDeleted')}
                preview={t('settings.sessions.showDeleted.preview', {
                  count: deletedRows.length,
                })}
                onClick={() => setListFilter('deleted')}
              />
            ) : null}
          </SettingsGroup>
        </>
      )}
    </div>
  )
}
