import { usePromptAccountLogin } from './promptAccountLogin.ts'
/**
 * 「已发给线上服务」— local ledger timeline; delete when cloud API available.
 */
import { useCallback, useEffect, useState } from 'react'
import { Button } from '../Button'
import { SettingsActionRow } from '../SettingsActionRow'
import { requestHostConfirm } from '../../lib/hostDialog.ts'
import { Notice } from '../Notice'
import { SettingsGroup } from '../SettingsGroup'
import { useT } from '../../lib/i18n/react'
import {
  cloudDeleteDiagnosticUpload,
  cloudDeleteAllDiagnosticUploads,
  formatUnknownError,
  getCloudSessionToken,
} from '../../lib/cloud/index.ts'
import {
  listCloudUploadLedger,
  removeCloudUploadByCloudId,
  removeCloudUploadById,
  subscribeCloudUploadLedger,
  type CloudUploadCategory,
  type CloudUploadChannel,
  type CloudUploadLedgerEntry,
} from '../../lib/diagnostics/cloudUploadLedger.ts'

function channelLabelKey(channel: CloudUploadChannel): string {
  return `settings.online.uploads.channel.${channel}`
}

function categoryLabelKey(category: CloudUploadCategory): string {
  return `settings.online.uploads.category.${category}`
}

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString()
  } catch {
    return String(ts)
  }
}

export function OnlineUploadsPage({
  onMessage,
  onError,
}: {
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}) {
  const t = useT()
  const promptAccountLogin = usePromptAccountLogin()
  const [rows, setRows] = useState(() => listCloudUploadLedger())
  const [busyId, setBusyId] = useState<string | null>(null)
  const [busyAll, setBusyAll] = useState(false)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const signedIn = Boolean(getCloudSessionToken())

  useEffect(() => {
    return subscribeCloudUploadLedger(() => {
      setRows(listCloudUploadLedger())
    })
  }, [])

  const refresh = useCallback(() => {
    setRows(listCloudUploadLedger())
  }, [])

  const deleteOne = async (row: CloudUploadLedgerEntry) => {
    if (row.cloudId && !signedIn) return promptAccountLogin(t('settings.online.uploads.login'))
    const ok = await requestHostConfirm({
      title: t('chrome.common.delete'),
      body: t('settings.online.uploads.deleteConfirm'),
      confirmLabel: t('chrome.common.delete'),
      cancelLabel: t('chrome.common.cancel'),
      danger: true,
    })
    if (!ok) return
    setBusyId(row.id)
    try {
      if (row.cloudId) {
        await cloudDeleteDiagnosticUpload({
          cloudId: row.cloudId,
          channel: row.channel,
          sessionId: row.sessionId,
        })
        removeCloudUploadByCloudId(row.cloudId)
      } else {
        removeCloudUploadById(row.id)
      }
      refresh()
      onMessage?.(t('settings.online.uploads.deleted'))
    } catch (err) {
      onError?.(formatUnknownError(err))
    } finally {
      setBusyId(null)
    }
  }

  const deleteAll = async () => {
    const hasCloud = rows.some((row) => Boolean(row.cloudId))
    if (hasCloud && !signedIn) return promptAccountLogin(t('settings.online.uploads.login'))
    const okAll = await requestHostConfirm({
      title: t('chrome.common.delete'),
      body: t('settings.online.uploads.deleteAllConfirm'),
      confirmLabel: t('chrome.common.delete'),
      cancelLabel: t('chrome.common.cancel'),
      danger: true,
    })
    if (!okAll) return
    setBusyAll(true)
    try {
      if (hasCloud) {
        await cloudDeleteAllDiagnosticUploads()
      }
      const { clearCloudUploadLedger } = await import(
        '../../lib/diagnostics/cloudUploadLedger.ts'
      )
      clearCloudUploadLedger()
      refresh()
      onMessage?.(t('settings.online.uploads.deletedAll'))
    } catch (err) {
      onError?.(formatUnknownError(err))
    } finally {
      setBusyAll(false)
    }
  }

  return (
    <div className="settings-stack">
      {!rows.length ? (
        <Notice>{t('settings.online.uploads.empty')}</Notice>
      ) : null}
      <SettingsGroup
        footer={
          <>
            <p>{t('settings.online.uploads.hint')}</p>
            <p>{t('settings.online.uploads.footerNote')}</p>
          </>
        }
      >
        {rows.length ? (
          <ul className="online-uploads-list">
            {rows.map((row) => (
              <li key={row.id} className="online-uploads-row">
                <div className="online-uploads-row-main">
                  <div className="online-uploads-row-title">
                    {t(channelLabelKey(row.channel))}
                    {row.appName ? ` · ${row.appName}` : ''}
                  </div>
                  <div className="online-uploads-row-meta">
                    {formatTime(row.ts)}
                  </div>
                  <div className="online-uploads-row-cats">
                    {row.categories.map((cat) => (
                      <span key={cat} className="online-uploads-cat">
                        {t(categoryLabelKey(cat))}
                      </span>
                    ))}
                  </div>
                  <p className="online-uploads-summary">{row.summary}</p>
                  {expandedId === row.id ? (
                    <div className="online-uploads-detail">
                      {row.correlationId ? (
                        <p className="field-hint">
                          {t('settings.online.uploads.correlationId')}:{' '}
                          {row.correlationId}
                        </p>
                      ) : null}
                      {row.fingerprint ? (
                        <p className="field-hint">
                          {t('settings.online.uploads.fingerprint')}:{' '}
                          {row.fingerprint}
                        </p>
                      ) : null}
                      {row.sessionId ? (
                        <p className="field-hint">
                          {t('settings.online.uploads.sessionId')}: {row.sessionId}
                        </p>
                      ) : null}
                      {row.truncated ? (
                        <p className="field-hint">
                          {t('settings.online.uploads.truncated')}
                        </p>
                      ) : null}
                      {row.omittedPaths?.length ? (
                        <p className="field-hint">
                          {t('settings.online.uploads.omitted', {
                            count: row.omittedPaths.length,
                          })}
                          : {row.omittedPaths.slice(0, 8).join(', ')}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
                <div className="online-uploads-row-actions">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() =>
                      setExpandedId((cur) => (cur === row.id ? null : row.id))
                    }
                  >
                    {expandedId === row.id
                      ? t('settings.online.uploads.collapse')
                      : t('settings.online.uploads.expand')}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={busyId === row.id || busyAll}
                    onClick={() => void deleteOne(row)}
                  >
                    {t('settings.online.uploads.delete')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </SettingsGroup>
      {rows.length ? (
        <SettingsGroup>
          <SettingsActionRow
            title={t('settings.online.uploads.deleteAll')}
            danger
            disabled={busyAll}
            busy={busyAll}
            busyLabel={t('settings.common.loading')}
            onClick={() => void deleteAll()}
          />
        </SettingsGroup>
      ) : null}
    </div>
  )
}
