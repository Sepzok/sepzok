import { PERSONAL_WEB } from '../../lib/personalWeb.ts'
import { useEffect, useRef, useState } from 'react'
import { recordAndSoftMessage } from '../../lib/diagnostics/userFacingError'
import { Button } from '../Button'
import { Field, TextArea } from '../Field'
import { Modal } from '../Modal'
import { SettingsActionRow } from '../SettingsActionRow'
import { SettingsGroup } from '../SettingsGroup'
import { SettingsNavRow } from '../SettingsNavRow'
import { useLocale, useT } from '../../lib/i18n/react'
import {
  applyRepairPackage,
  parseRepairPackageRaw,
  resolveRepairInstallTarget,
} from '../../lib/diagnostics/applyRepairDelivery'
import {
  persistRepairThreadToApp,
} from '../../lib/diagnostics/repairTranscript'
import { requestOpenUserFeedback } from '../../lib/diagnostics/screenshotFeedback'
import {
  clearSentFeedback,
  listSentFeedback,
  subscribeSentFeedback,
  type SentFeedbackRecord,
} from '../../lib/diagnostics/sentFeedback'
import {
  cloudFollowUpFeedback,
  cloudGetRepairPackage,
  cloudListMyFeedback,
  isCloudEnabled,
  type CloudFeedbackView,
} from '../../lib/cloud/index.ts'
import {
  mergeSentAndCloud,
  preferFresherCloudRows,
} from '../../lib/diagnostics/mergeFeedbackList.ts'
import { appendStableIds } from '../../lib/settings/appendStableIds.ts'
import { feedbackDisplayStatus } from '../../lib/diagnostics/feedbackWorkStatus.ts'
import {
  clampFeedbackListPage,
  feedbackListPageCount,
  sliceFeedbackListPage,
} from '../../lib/diagnostics/paginateFeedbackList.ts'
import type { SettingsPage } from '../../lib/settingsNav'
import { resolveFeedbackListTitle } from '../../lib/diagnostics/feedbackListTitle.ts'

export function HelpFeedbackPanel({
  onNavigate,
  onMessage,
  onOpenApp,
}: {
  onNavigate: (page: SettingsPage) => void
  onMessage?: (msg: string) => void
  onOpenApp?: (appId: string) => void
}) {
  const t = useT()
  const locale = useLocale()
  const [sent, setSent] = useState<SentFeedbackRecord[]>(() => listSentFeedback())
  const sentOrderRef = useRef<string[]>([])
  const [remotes, setRemotes] = useState<CloudFeedbackView[]>([])
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [techOpenId, setTechOpenId] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [listRefreshing, setListRefreshing] = useState(false)
  const [listPage, setListPage] = useState(1)
  const [installId, setInstallId] = useState<string | null>(null)

  useEffect(() => {
    return subscribeSentFeedback(() => {
      setSent(listSentFeedback())
    })
  }, [])

  const applyRemoteRows = (rows: CloudFeedbackView[]) => {
    setRemotes((cur) => preferFresherCloudRows(cur, rows))
  }

  const resolveRepairAppId = (
    remote: CloudFeedbackView,
    row?: SentFeedbackRecord,
  ): string | undefined => {
    const fromRepair = String(remote.repair?.appId || '').trim()
    if (fromRepair) return fromRepair
    const fromSent = String(row?.appId || '').trim()
    return fromSent || undefined
  }

  useEffect(() => {
    let cancelled = false
    if (!isCloudEnabled()) return
    const pull = (replaceEmpty = false) => {
      void cloudListMyFeedback()
        .then((rows) => {
          if (cancelled) return
          if (replaceEmpty) {
            setRemotes(rows)
            return
          }
          applyRemoteRows(rows)
        })
        .catch(() => {
          if (cancelled) return
          if (replaceEmpty) setRemotes([])
        })
    }
    pull(true)
    const onVisible = () => {
      if (document.visibilityState === 'visible') pull()
    }
    document.addEventListener('visibilitychange', onVisible)
    const timer = window.setInterval(onVisible, 20_000)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    for (const remote of remotes) {
      if (remote.category !== 'repair' && remote.source !== 'studio-repair') {
        continue
      }
      const row = sent.find((item) => item.cloudId === remote.id)
      const appId = resolveRepairAppId(remote, row)
      if (!appId) continue
      void persistRepairThreadToApp(appId, remote.thread)
    }
  }, [remotes, sent])

  const refreshSentList = async () => {
    if (listRefreshing) return
    setListRefreshing(true)
    setSent(listSentFeedback())
    try {
      if (!isCloudEnabled()) return
      const rows = await cloudListMyFeedback()
      setRemotes(rows)
      onMessage?.(t('settings.userFeedback.sentRefreshed'))
    } catch (err) {
      onMessage?.(
        recordAndSoftMessage(err, { tags: ['HelpFeedbackPanel'] }),
      )
    } finally {
      setListRefreshing(false)
    }
  }

  const formatTime = (ts: number) => {
    try {
      return new Date(ts).toLocaleString(locale)
    } catch {
      return String(ts)
    }
  }

  const sendFollowUp = async (row: SentFeedbackRecord, remote: CloudFeedbackView) => {
    const text = String(drafts[row.id] || '').trim()
    if (!text || busyId) return
    setBusyId(row.id)
    try {
      const next = await cloudFollowUpFeedback(remote.id, text)
      setRemotes((cur) => {
        const merged = cur.map((item) => (item.id === next.id ? next : item))
        return merged.some((item) => item.id === next.id) ? merged : [next, ...cur]
      })
      setDrafts((cur) => ({ ...cur, [row.id]: '' }))
      onMessage?.(t('settings.userFeedback.followUpSent'))
    } catch (err) {
      onMessage?.(recordAndSoftMessage(err, { tags: ['HelpFeedbackPanel'] }))
    } finally {
      setBusyId(null)
    }
  }

  const installRepair = async (remote: CloudFeedbackView) => {
    if (PERSONAL_WEB || !remote.repair?.available || busyId) return
    setBusyId(remote.id)
    try {
      const payload = await cloudGetRepairPackage(remote.id)
      const pkg = parseRepairPackageRaw(payload.package)
      const preferredId = resolveRepairInstallTarget({
        repairAppId: payload.appId || remote.repair.appId,
        packageAppId: pkg.app.id,
      })
      const { app } = await applyRepairPackage(pkg, preferredId, {
        diagnosticId: remote.id,
        thread: remote.thread,
      })
      setInstallId(null)
      onMessage?.(t('settings.userFeedback.repair.installed', { name: app.name }))
      onOpenApp?.(app.id)
    } catch (err) {
      onMessage?.(
        recordAndSoftMessage(err, { tags: ['HelpFeedbackPanel'] }),
      )
    } finally {
      setBusyId(null)
    }
  }

  const mergedItems = mergeSentAndCloud(sent, remotes)
  const itemIds = appendStableIds(
    sentOrderRef.current,
    mergedItems.map((item) => item.row.id),
  )
  sentOrderRef.current = itemIds
  const mergedById = new Map(mergedItems.map((item) => [item.row.id, item]))
  const items = itemIds.flatMap((id) => {
    const item = mergedById.get(id)
    return item ? [item] : []
  })
  const installRemote = installId
    ? remotes.find((item) => item.id === installId) || null
    : null
  const installName =
    installRemote?.repair?.appName ||
    installRemote?.repair?.appId ||
    t('settings.userFeedback.repair.fallbackName')
  const pageCount = feedbackListPageCount(items.length)
  const currentPage = clampFeedbackListPage(listPage, items.length)
  const pageItems = sliceFeedbackListPage(items, currentPage)

  return (
    <div className="settings-stack">
      <SettingsGroup>
        <SettingsNavRow
          title={t('settings.userFeedback.navTitle')}
          preview={t('settings.userFeedback.navPreview')}
          onClick={() => requestOpenUserFeedback({ source: 'settings' })}
        />
        <SettingsNavRow
          title={t('settings.page.diagnostics.journal')}
          preview={t('settings.nav.diagnostics.previewEmpty')}
          onClick={() => onNavigate('online-journal')}
        />
      </SettingsGroup>
      <section className="help-feedback-sent" aria-labelledby="help-feedback-sent-title">
        <div className="help-feedback-sent-head">
          <div className="help-feedback-sent-heading">
            <h3 id="help-feedback-sent-title" className="settings-group-title">
              {t('settings.userFeedback.sentTitle')}
            </h3>
            {items.length ? (
              <p className="help-feedback-sent-count">
                {t('settings.userFeedback.sentCount', { count: items.length })}
              </p>
            ) : null}
          </div>
          <div className="help-feedback-sent-actions">
            <Button
              variant="ghost"
              className="help-feedback-sent-refresh"
              loading={listRefreshing}
              loadingLabel={t('settings.common.loading')}
              onClick={() => void refreshSentList()}
            >
              {t('settings.common.refresh')}
            </Button>
          </div>
        </div>
        {items.length === 0 ? (
          <p className="help-feedback-sent-empty">
            {t('settings.userFeedback.sentEmpty')}
          </p>
        ) : (
          <SettingsGroup>
            <div className="help-feedback-sent-list" role="list">
            {pageItems.map(({ row, remote }) => {
              const open = expandedId === row.id
              const displayStatus = feedbackDisplayStatus(remote)
              const meta = [
                formatTime(row.sentAt),
                t(`settings.userFeedback.sentPath.${row.path}`),
                row.imageCount
                  ? t('settings.userFeedback.sentImages', { count: row.imageCount })
                  : '',
              ]
                .filter(Boolean)
                .join(' · ')
              return (
                <div
                  key={row.id}
                  className={`help-feedback-sent-item${open ? ' is-open' : ''}`}
                  role="listitem"
                >
                  <div className="issue-journal-head">
                    <div className="issue-journal-main">
                      <div className="help-feedback-title-row">
                        <strong>
                          {resolveFeedbackListTitle({
                            title: remote?.title || row.title,
                            message: remote?.message || row.message,
                          })}
                        </strong>
                        {displayStatus ? (
                          <span
                            className="help-feedback-work-status"
                            data-status={displayStatus}
                          >
                            {t(`settings.userFeedback.workStatus.${displayStatus}`)}
                          </span>
                        ) : null}
                        {!PERSONAL_WEB && remote?.repair?.available ? (
                          <span
                            className="help-feedback-work-status"
                            data-status="ready"
                          >
                            {t('settings.userFeedback.repair.ready')}
                          </span>
                        ) : null}
                      </div>
                      <span className="issue-journal-meta">{meta}</span>
                      {open ? null : (
                        <span className="issue-journal-preview">{row.message}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="issue-journal-toggle"
                      aria-expanded={open}
                      onClick={() => {
                        const opening = expandedId !== row.id
                        setExpandedId(opening ? row.id : null)
                        if (opening && isCloudEnabled()) {
                          void cloudListMyFeedback()
                            .then((rows) => applyRemoteRows(rows))
                            .catch(() => {})
                        }
                      }}
                    >
                      {t('settings.userFeedback.sentToggle')}
                    </button>
                  </div>
                  {open ? (
                    <div className="help-feedback-thread">
                      <pre className="issue-journal-detail">{row.message}</pre>
                      {remote?.thread.map((entry) => (
                        <div
                          key={entry.id}
                          className={`help-feedback-turn is-${entry.role}`}
                        >
                          <span className="issue-journal-meta">
                            {entry.role === 'ops'
                              ? t('settings.userFeedback.replyTitle')
                              : t('settings.userFeedback.followUpLabel')}
                            {' · '}
                            {formatTime(entry.at)}
                          </span>
                          <pre className="issue-journal-detail">{entry.message}</pre>
                          {entry.tech ? (
                            <div className="help-feedback-tech">
                              <div className="issue-journal-head">
                                <span className="issue-journal-meta">
                                  {t('settings.userFeedback.techTitle')}
                                </span>
                                <button
                                  type="button"
                                  className="issue-journal-toggle"
                                  aria-expanded={techOpenId === entry.id}
                                  onClick={() =>
                                    setTechOpenId((id) =>
                                      id === entry.id ? null : entry.id,
                                    )
                                  }
                                >
                                  {t('settings.userFeedback.techToggle')}
                                </button>
                              </div>
                              {techOpenId === entry.id ? (
                                <pre className="issue-journal-detail">{entry.tech}</pre>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      ))}
                      {!PERSONAL_WEB && remote?.repair?.available ? (
                        <Button
                          className="help-feedback-repair-install"
                          disabled={busyId === row.id}
                          onClick={() => setInstallId(remote.id)}
                        >
                          {t('settings.userFeedback.repair.install')}
                        </Button>
                      ) : null}
                      {remote && !remote.threadLocked && remote.followupRemaining > 0 ? (
                        <Field label={t('settings.userFeedback.followUp')}>
                          <p className="settings-section-preview">
                            {t('settings.userFeedback.followUpHint', {
                              count: remote.followupRemaining,
                            })}
                          </p>
                          <TextArea
                            rows={3}
                            maxLength={2000}
                            value={drafts[row.id] || ''}
                            onChange={(ev) =>
                              setDrafts((cur) => ({
                                ...cur,
                                [row.id]: ev.target.value,
                              }))
                            }
                          />
                          <Button
                            className="help-feedback-followup-send"
                            disabled={busyId === row.id || !String(drafts[row.id] || '').trim()}
                            onClick={() => void sendFollowUp(row, remote)}
                          >
                            {t('settings.userFeedback.followUpSend')}
                          </Button>
                        </Field>
                      ) : null}
                      {remote?.threadLocked ? (
                        <p className="help-feedback-sent-empty">
                          {t('settings.userFeedback.threadLocked')}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              )
            })}
          </div>
          </SettingsGroup>
        )}
        {items.length > 0 && pageCount > 1 ? (
          <div
            className="help-feedback-sent-pager"
            role="navigation"
            aria-label={t('settings.userFeedback.sentTitle')}
          >
            <Button
              variant="ghost"
              className="help-feedback-sent-page-prev"
              disabled={currentPage <= 1}
              onClick={() => setListPage(currentPage - 1)}
            >
              {t('settings.userFeedback.pagePrev')}
            </Button>
            <p className="help-feedback-sent-page-status">
              {t('settings.userFeedback.pageStatus', {
                page: currentPage,
                pages: pageCount,
              })}
            </p>
            <Button
              variant="ghost"
              className="help-feedback-sent-page-next"
              disabled={currentPage >= pageCount}
              onClick={() => setListPage(currentPage + 1)}
            >
              {t('settings.userFeedback.pageNext')}
            </Button>
          </div>
        ) : null}
      </section>
      {sent.length ? (
        <SettingsGroup>
          <SettingsActionRow
            title={t('settings.userFeedback.sentClear')}
            danger
            onClick={() => {
              clearSentFeedback()
              setSent([])
              setExpandedId(null)
              setTechOpenId(null)
              setListPage(1)
              onMessage?.(t('settings.userFeedback.sentCleared'))
            }}
          />
        </SettingsGroup>
      ) : null}
      {installRemote?.repair?.available ? (
        <Modal
          title={t('settings.userFeedback.repair.title', {
            name: installName,
          })}
          confirmLabel={t('settings.userFeedback.repair.confirm')}
          busy={busyId === installRemote.id}
          onConfirm={() => void installRepair(installRemote)}
          onCancel={() => {
            if (busyId === installRemote.id) return
            setInstallId(null)
          }}
        >
          <p>{t('settings.userFeedback.repair.body')}</p>
        </Modal>
      ) : null}
    </div>
  )
}
