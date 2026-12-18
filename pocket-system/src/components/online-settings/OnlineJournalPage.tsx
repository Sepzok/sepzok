import { useEffect, useMemo, useState } from 'react'
import { Button } from '../Button'
import { SettingsActionRow } from '../SettingsActionRow'
import { SettingsGroup } from '../SettingsGroup'
import { DiagnosticExportModal } from '../DiagnosticExportModal'
import { useLocale, useT } from '../../lib/i18n/react'
import {
  clearIssueJournal,
  ISSUE_KINDS,
  ISSUE_LEVELS,
  issueJournalCount,
  listIssues,
  subscribeIssueJournal,
  type IssueKind,
  type IssueLevel,
  type IssueRecord,
} from '../../lib/diagnostics/issueJournal'
import {
  buildFeedbackJournalIssues,
  buildJournalFeedbackPrefill,
  pruneJournalSelection,
  resolveSingleJournalAppId,
  toggleJournalSelectAll,
  toggleJournalSelection,
} from '../../lib/diagnostics/journalFeedback'
import { requestOpenUserFeedback } from '../../lib/diagnostics/screenshotFeedback'
import { softErrorMessage } from '../../lib/diagnostics/userFacingError'

export function OnlineJournalPage({
  onMessage,
  onError,
}: {
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}) {
  const t = useT()
  const locale = useLocale()
  const [issueCount, setIssueCount] = useState(() => issueJournalCount())
  const [issues, setIssues] = useState<IssueRecord[]>(() =>
    listIssues().slice().reverse(),
  )
  const [expandedIssueId, setExpandedIssueId] = useState<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [kindFilter, setKindFilter] = useState<IssueKind | 'all'>('all')
  const [levelFilter, setLevelFilter] = useState<IssueLevel | 'all'>('all')
  const [exportOpen, setExportOpen] = useState(false)

  useEffect(() => {
    return subscribeIssueJournal(() => {
      const next = listIssues().slice().reverse()
      setIssueCount(issueJournalCount())
      setIssues(next)
      setSelectedIds((cur) =>
        pruneJournalSelection(
          cur,
          next.map((item) => item.id),
        ),
      )
    })
  }, [])

  const kindLabel = (kind: IssueKind) =>
    t(`settings.diagnostics.journal.kind.${kind}`)
  const levelLabel = (level: IssueLevel) =>
    t(`settings.diagnostics.journal.level.${level}`)
  const filteredIssues = issues.filter((issue) => {
    if (kindFilter !== 'all' && issue.kind !== kindFilter) return false
    if (levelFilter !== 'all' && issue.level !== levelFilter) return false
    return true
  })
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds])
  const selectedIssues = useMemo(
    () => issues.filter((issue) => selectedIdSet.has(issue.id)),
    [issues, selectedIdSet],
  )
  const allVisibleSelected =
    filteredIssues.length > 0 &&
    filteredIssues.every((issue) => selectedIdSet.has(issue.id))

  const sendSelectedToOfficial = () => {
    if (selectedIssues.length === 0) return
    requestOpenUserFeedback({
      source: 'journal',
      appId: resolveSingleJournalAppId(selectedIssues),
      prefill: buildJournalFeedbackPrefill(selectedIssues, t),
      journalIssues: buildFeedbackJournalIssues(selectedIssues),
    })
  }
  const formatIssueTime = (ts: number) => {
    try {
      return new Date(ts).toLocaleString(locale)
    } catch {
      return String(ts)
    }
  }

  return (
    <div className="settings-stack help-journal-page">
      <SettingsGroup>
        <SettingsActionRow
          title={t('settings.diagnostics.export')}
          onClick={() => setExportOpen(true)}
        />
      </SettingsGroup>
      <p className="help-journal-count">
        {t('settings.diagnostics.journal.count', { count: issueCount })}
      </p>
      <p className="help-journal-count">
        {t('settings.diagnostics.journal.filter.level')}
      </p>
      <div
        className="issue-journal-filters"
        role="group"
        aria-label={t('settings.diagnostics.journal.filter.level')}
      >
        <button
          type="button"
          className={`issue-journal-filter${levelFilter === 'all' ? ' is-active' : ''}`}
          aria-pressed={levelFilter === 'all'}
          onClick={() => setLevelFilter('all')}
        >
          {t('settings.diagnostics.journal.filter.all')}
        </button>
        {ISSUE_LEVELS.map((level) => (
          <button
            key={level}
            type="button"
            className={`issue-journal-filter${levelFilter === level ? ' is-active' : ''}`}
            aria-pressed={levelFilter === level}
            onClick={() => setLevelFilter(level)}
          >
            {levelLabel(level)}
          </button>
        ))}
      </div>
      <p className="help-journal-count">
        {t('settings.diagnostics.journal.filter.label')}
      </p>
      <div
        className="issue-journal-filters"
        role="group"
        aria-label={t('settings.diagnostics.journal.filter.label')}
      >
        <button
          type="button"
          className={`issue-journal-filter${kindFilter === 'all' ? ' is-active' : ''}`}
          aria-pressed={kindFilter === 'all'}
          onClick={() => setKindFilter('all')}
        >
          {t('settings.diagnostics.journal.filter.all')}
        </button>
        {ISSUE_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            className={`issue-journal-filter${kindFilter === kind ? ' is-active' : ''}`}
            aria-pressed={kindFilter === kind}
            onClick={() => setKindFilter(kind)}
          >
            {kindLabel(kind)}
          </button>
        ))}
      </div>
      {filteredIssues.length === 0 ? (
        <p className="help-journal-empty">{t('settings.diagnostics.journal.empty')}</p>
      ) : (
        <>
          <div className="issue-journal-selection-bar">
            <div className="issue-journal-selection-left">
              <Button
                variant="ghost"
                onClick={() =>
                  setSelectedIds((cur) =>
                    toggleJournalSelectAll(
                      cur,
                      filteredIssues.map((item) => item.id),
                    ),
                  )
                }
              >
                {allVisibleSelected
                  ? t('settings.diagnostics.journal.unselectAll')
                  : t('settings.diagnostics.journal.selectAll')}
              </Button>
              {selectedIssues.length > 0 ? (
                <span className="issue-journal-selection-count">
                  {t('settings.diagnostics.journal.selectedCount', {
                    count: selectedIssues.length,
                  })}
                </span>
              ) : null}
            </div>
            <Button
              variant="primary"
              disabled={selectedIssues.length === 0}
              onClick={sendSelectedToOfficial}
            >
              {t('settings.diagnostics.journal.sendFeedback')}
            </Button>
          </div>
          <SettingsGroup>
            <div className="help-journal-list" role="list">
            {filteredIssues.map((issue) => {
              const open = expandedIssueId === issue.id
              const checked = selectedIdSet.has(issue.id)
              const detail =
                issue.formatted ||
                [issue.message, issue.stack].filter(Boolean).join('\n\n') ||
                t('settings.diagnostics.journal.noDetail')
              const title = issue.appName
                ? `${kindLabel(issue.kind)} · ${issue.appName}`
                : kindLabel(issue.kind)
              return (
                <div
                  key={issue.id}
                  className={`help-journal-item${open ? ' is-open' : ''}${checked ? ' is-selected' : ''}`}
                  role="listitem"
                >
                  <div className="issue-journal-head issue-journal-head--selectable">
                    <label className="issue-journal-check">
                      <input
                        type="checkbox"
                        checked={checked}
                        aria-label={t('settings.diagnostics.journal.selectRow', {
                          title,
                        })}
                        onChange={() =>
                          setSelectedIds((cur) =>
                            toggleJournalSelection(cur, issue.id),
                          )
                        }
                      />
                    </label>
                    <div
                      className="issue-journal-main"
                      onClick={() =>
                        setSelectedIds((cur) =>
                          toggleJournalSelection(cur, issue.id),
                        )
                      }
                    >
                      <strong>
                        <span
                          className="issue-journal-level"
                          data-level={issue.level}
                        >
                          {levelLabel(issue.level)}
                        </span>
                        {title}
                      </strong>
                      <span className="issue-journal-meta">
                        {formatIssueTime(issue.ts)}
                        {(issue.count ?? 1) > 1
                          ? ` · ${t('settings.diagnostics.journal.mergeCount', {
                              count: issue.count ?? 1,
                            })}`
                          : null}
                      </span>
                      {open ? null : (
                        <span className="issue-journal-preview">
                          {issue.message.slice(0, 120)}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="issue-journal-toggle"
                      aria-expanded={open}
                      onClick={() =>
                        setExpandedIssueId((id) =>
                          id === issue.id ? null : issue.id,
                        )
                      }
                    >
                      {t('settings.diagnostics.journal.toggle')}
                    </button>
                  </div>
                  {open ? (
                    <pre className="issue-journal-detail">{detail}</pre>
                  ) : null}
                </div>
              )
            })}
            </div>
          </SettingsGroup>
        </>
      )}
      <SettingsGroup>
        <SettingsActionRow
          title={t('settings.diagnostics.clear')}
          danger
          disabled={issueCount === 0}
          onClick={() => {
            clearIssueJournal()
            setIssueCount(0)
            setIssues([])
            setSelectedIds([])
            setExpandedIssueId(null)
            setKindFilter('all')
            setLevelFilter('all')
            onMessage?.(t('settings.diagnostics.cleared'))
          }}
        />
      </SettingsGroup>
      {exportOpen ? (
        <DiagnosticExportModal
          onClose={() => setExportOpen(false)}
          onDone={(msg) => onMessage?.(msg)}
          onError={(msg) => onError?.(softErrorMessage(msg))}
        />
      ) : null}
    </div>
  )
}
