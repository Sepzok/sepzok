import { useEffect, useMemo, useRef, useState } from 'react'
import { BackupCatalogPanel } from './BackupCatalogPanel'
import { AppPickOverlay } from './AppPickOverlay'
import { Modal } from './Modal'
import { Notice } from './Notice'
import { SettingsActionRow } from './SettingsActionRow'
import { SettingsChoiceRow } from './SettingsChoiceRow'
import { SettingsGroup } from './SettingsGroup'
import { SettingsPendingRow } from './SettingsPendingRow'
import { SettingsToggleRow } from './SettingsToggleRow'
import { useT } from '../lib/i18n/react'
import {
  CloudApiError,
  cloudCreateBackupSnapshot,
  cloudDeleteBackupSnapshot,
  cloudDownloadBackupObject,
  cloudGetBackupLibrary,
  cloudGetBackupSnapshot,
  cloudListBackupSnapshots,
  cloudUploadBackupObject,
  formatUnknownError,
} from '../lib/cloud/index.ts'
import { mergeBackupDocuments } from '../lib/cloud/backupBundle.ts'
import {
  buildUserBackup,
  formatBackupSize,
  formatUserBackupProgress,
  gunzipToText,
  gzipUserBackup,
  parseUserBackup,
  restoreUserBackup,
  type UserBackupProgress,
} from '../lib/cloud/userBackup.ts'
import {
  defaultBackupSelection,
  type BackupCatalogItem,
} from '../lib/cloud/backupCatalog.ts'
import {
  applyAppStorageMutation,
  clearAppStorage,
  listApps,
} from '../lib/db.ts'
import { installOrUpdateFromPackage } from '../lib/appsDedupe.ts'
import type { PocketApp } from '../types'

interface Props {
  signedIn: boolean
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
  onGoAccount: () => void
}

export function AppBackupPanel({
  signedIn,
  onMessage,
  onError,
  onGoAccount,
}: Props) {
  const t = useT()
  const [includeStorage, setIncludeStorage] = useState(true)
  const [includeMessages, setIncludeMessages] = useState(true)
  const [includeHostSettings, setIncludeHostSettings] = useState(false)
  const [backups, setBackups] = useState<
    { id: string; createdAt: number; appCount: number; sizeBytes: number }[] | null
  >(null)
  const [byteUsed, setByteUsed] = useState(0)
  const [byteLimit, setByteLimit] = useState(0)
  const [busy, setBusy] = useState(false)
  const [uploadPhase, setUploadPhase] = useState<'idle' | 'packing' | 'uploading'>(
    'idle',
  )
  const [status, setStatus] = useState('')
  const [localError, setLocalError] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [restoreId, setRestoreId] = useState<string | null>(null)
  const [restoreRows, setRestoreRows] = useState<BackupCatalogItem[] | null>(null)
  const [restoreObjects, setRestoreObjects] = useState<Map<string, string>>(new Map())
  const [restoreSelected, setRestoreSelected] = useState<Set<string>>(new Set())
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [pickOpen, setPickOpen] = useState(false)
  const [pickApps, setPickApps] = useState<PocketApp[]>([])
  const workLockRef = useRef(false)

  const restoreItems = useMemo(() => restoreRows || [], [restoreRows])

  const report = (ev: UserBackupProgress) => {
    setStatus(formatUserBackupProgress(ev))
  }

  const fail = (err: unknown) => {
    const msg = formatUnknownError(err)
    setStatus('')
    setLocalError(msg)
    onError?.(msg)
  }

  const refresh = async () => {
    if (!signedIn) {
      setBackups([])
      return
    }
    const [listed, library] = await Promise.all([
      cloudListBackupSnapshots(),
      cloudGetBackupLibrary(),
    ])
    setBackups(listed.snapshots || [])
    setByteUsed(library.byteUsed || 0)
    setByteLimit(listed.byteLimit || library.byteLimit || 0)
  }

  useEffect(() => {
    void refresh().catch((err) => fail(err))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn])

  if (!signedIn) {
    return (
      <div className="settings-stack">
        <SettingsGroup footer={t('settings.cloud.backup.needLogin')}>
          <SettingsActionRow
            title={t('settings.cloud.backup.goAccount')}
            onClick={onGoAccount}
          />
        </SettingsGroup>
      </div>
    )
  }

  const working = busy || uploadPhase !== 'idle'

  return (
    <div className="settings-stack" data-testid="cloud-cap-library">
      {status ? <Notice>{status}</Notice> : null}
      {localError ? <Notice tone="error">{localError}</Notice> : null}

      <SettingsGroup
        title={t('settings.cloud.backup.backupSection')}
        footer={
          <span className="settings-stable-footer">
            {backups && backups.length === 0
              ? t('settings.cloud.backup.empty')
              : '\u00a0'}
          </span>
        }
      >
        <SettingsToggleRow
          title={t('settings.cloud.backup.includeStorage')}
          checked={includeStorage}
          disabled={working}
          onChange={setIncludeStorage}
        />
        <SettingsToggleRow
          title={t('settings.cloud.backup.includeMessages')}
          checked={includeMessages}
          disabled={working}
          onChange={setIncludeMessages}
        />
        <SettingsToggleRow
          title={t('settings.localData.includeHostSettings')}
          hint={t('settings.localData.includeHostSettingsHint')}
          checked={includeHostSettings}
          disabled={working}
          onChange={setIncludeHostSettings}
        />
        <SettingsActionRow
          title={t('settings.cloud.backup.upload')}
          preview={t('settings.cloud.backup.hint', {
            used: formatBackupSize(byteUsed),
            limit: byteLimit ? formatBackupSize(byteLimit) : '—',
          })}
          disabled={working}
          busy={uploadPhase !== 'idle'}
          busyLabel={status || undefined}
          onClick={() => {
            void (async () => {
              try {
                const apps = await listApps()
                setPickApps(apps)
                setPickOpen(true)
              } catch (err) {
                fail(err)
              }
            })()
          }}
        />
        {backups == null ? (
          <SettingsPendingRow />
        ) : (
          backups.map((b) => (
            <SettingsChoiceRow
              key={b.id}
              title={new Date(b.createdAt).toLocaleString()}
              preview={formatBackupSize(b.sizeBytes)}
              selected={selectedId === b.id}
              disabled={working}
              onClick={() => setSelectedId(b.id)}
            />
          ))
        )}
      </SettingsGroup>

      {selectedId && backups?.some((b) => b.id === selectedId) ? (
        <SettingsGroup>
            <SettingsActionRow
              title={t('settings.cloud.backup.restore')}
              disabled={working}
              busy={busy && restoreId !== null}
              busyLabel={status || undefined}
              onClick={() => {
                const id = selectedId
                if (!id) return
                setRestoreId(id)
                setRestoreRows(null)
                setRestoreObjects(new Map())
                setRestoreSelected(new Set())
                void (async () => {
                  workLockRef.current = true
                  setBusy(true)
                  setLocalError('')
                  try {
                    const got = await cloudGetBackupSnapshot(id)
                    const items = got.snapshot.items || []
                    const catalog: BackupCatalogItem[] = items.map((item) => ({
                      id: item.objectId,
                      category: item.kind === 'host' ? 'settings' : 'apps',
                      title: item.name || item.appId || item.objectId,
                      bytes: item.sizeBytes,
                    }))
                    setRestoreRows(catalog)
                    setRestoreObjects(
                      new Map(items.map((item) => [item.objectId, item.objectId])),
                    )
                    setRestoreSelected(defaultBackupSelection(catalog))
                    setStatus('')
                  } catch (err) {
                    setRestoreId(null)
                    setRestoreRows(null)
                    fail(err)
                  } finally {
                    workLockRef.current = false
                    setBusy(false)
                  }
                })()
              }}
            />
        </SettingsGroup>
      ) : null}

      {selectedId && backups?.some((b) => b.id === selectedId) ? (
        <SettingsGroup>
            <SettingsActionRow
              title={t('settings.cloud.backup.delete')}
              danger
              disabled={working}
              busy={busy && deleteId !== null}
              busyLabel={status || undefined}
              onClick={() => setDeleteId(selectedId)}
            />
        </SettingsGroup>
      ) : null}

      {pickOpen ? (
        <AppPickOverlay
          title={t('settings.cloud.backup.uploadTitle')}
          apps={pickApps}
          emptyTitle={t('settings.cloud.backup.noApps')}
          hint={status || undefined}
          multiple
          // Large catalogs (perf seed) must not all pack by default — hangs upload.
          defaultSelectedIds={
            pickApps.length <= 12 ? pickApps.map((app) => app.id) : []
          }
          confirmLabel={t('settings.cloud.backup.upload')}
          busy={uploadPhase !== 'idle'}
          lockCancelWhileBusy
          onPick={(apps) => {
            void (async () => {
              workLockRef.current = true
              setBusy(true)
              setLocalError('')
              setUploadPhase('packing')
              report({
                phase: 'app',
                current: 1,
                total: apps.length,
                name: apps[0]?.name,
              })
              try {
                const uploaded: string[] = []
                const failed: string[] = []
                let stopped = false
                for (const app of apps) {
                  report({
                    phase: 'app',
                    current: uploaded.length + failed.length + 1,
                    total: apps.length,
                    name: app.name,
                  })
                  try {
                    const built = await buildUserBackup([app], {
                      includeStorage,
                      includeMessages,
                      includeWorks: true,
                      includeHostSettings: false,
                      onProgress: report,
                    })
                    const doc = {
                      format: built.format,
                      version: built.version,
                      exportedAt: built.exportedAt,
                      deviceHint: built.deviceHint,
                      apps: built.apps,
                      ...(built.playPackages?.length
                        ? { playPackages: built.playPackages }
                        : {}),
                      ...(built.voxelPackages?.length
                        ? { voxelPackages: built.voxelPackages }
                        : {}),
                    }
                    const packed = await gzipUserBackup(doc, {
                      maxBytes: 64 * 1024 * 1024,
                      maxExpandedBytes: 64 * 1024 * 1024,
                      onProgress: report,
                    })
                    setUploadPhase('uploading')
                    report({ phase: 'upload', bytes: packed.body.length })
                    const saved = await cloudUploadBackupObject({
                      kind: 'app',
                      appId: app.id,
                      name: app.name || app.id,
                      body: packed.body,
                    })
                    uploaded.push(saved.id)
                  } catch (err) {
                    failed.push(app.name || app.id)
                    if (
                      err instanceof CloudApiError &&
                      (err.code === 'backup_byte_limit' || err.status === 409)
                    ) {
                      stopped = true
                      break
                    }
                  }
                }
                if (includeHostSettings && !stopped) {
                  try {
                    const hostDoc = await buildUserBackup([], {
                      includeStorage: false,
                      includeMessages: false,
                      includeWorks: true,
                      includeHostSettings: true,
                      onProgress: report,
                    })
                    const packed = await gzipUserBackup(hostDoc, {
                      maxBytes: 64 * 1024 * 1024,
                      maxExpandedBytes: 64 * 1024 * 1024,
                      onProgress: report,
                    })
                    const saved = await cloudUploadBackupObject({
                      kind: 'host',
                      appId: '',
                      name: t('settings.localData.catalog.settings'),
                      body: packed.body,
                    })
                    uploaded.push(saved.id)
                  } catch (err) {
                    failed.push(t('settings.localData.catalog.settings'))
                    if (
                      !(
                        err instanceof CloudApiError &&
                        (err.code === 'backup_byte_limit' || err.status === 409)
                      )
                    ) {
                      /* named below */
                    }
                  }
                }
                if (uploaded.length) {
                  await cloudCreateBackupSnapshot(uploaded)
                }
                setPickOpen(false)
                await refresh()
                if (failed.length) {
                  throw new Error(
                    t('settings.cloud.backup.uploadFailed', {
                      name: failed.join('、'),
                    }),
                  )
                }
                const okMsg = t('settings.cloud.backup.uploadOk')
                setStatus(okMsg)
                onMessage?.(okMsg)
              } catch (err) {
                setPickOpen(false)
                fail(err)
              } finally {
                workLockRef.current = false
                setBusy(false)
                setUploadPhase('idle')
              }
            })()
          }}
          onCancel={() => {
            if (workLockRef.current) return
            setPickOpen(false)
          }}
        />
      ) : null}

      {restoreId ? (
        <Modal
          title={t('settings.localData.importTitle')}
          confirmLabel={t('settings.localData.restoreCatalogConfirm')}
          busy={busy}
          confirmDisabled={!restoreRows || restoreSelected.size === 0}
          lockCancelWhileBusy
          onConfirm={() => {
            const rows = restoreRows
            const selected = restoreSelected
            const objects = restoreObjects
            if (!rows || selected.size === 0) return
            void (async () => {
              workLockRef.current = true
              setBusy(true)
              setLocalError('')
              try {
                const docs = []
                for (const item of rows) {
                  if (!selected.has(item.id)) continue
                  const objectId = objects.get(item.id)
                  if (!objectId) continue
                  report({ phase: 'download' })
                  const buf = await cloudDownloadBackupObject(objectId)
                  report({ phase: 'decompress' })
                  const text = await gunzipToText(buf)
                  docs.push(parseUserBackup(text))
                }
                const { restored } = await restoreUserBackup(
                  mergeBackupDocuments(docs),
                  {
                    installOrUpdateFromPackage,
                    clearAppStorage,
                    applyAppStorageMutation,
                    onProgress: report,
                  },
                )
                setRestoreId(null)
                setRestoreRows(null)
                setStatus('')
                onMessage?.(
                  t('settings.cloud.backup.restoreOk', {
                    count: String(restored),
                  }),
                )
              } catch (err) {
                setRestoreId(null)
                setRestoreRows(null)
                fail(err)
              } finally {
                workLockRef.current = false
                setBusy(false)
              }
            })()
          }}
          onCancel={() => {
            if (workLockRef.current) return
            setRestoreId(null)
            setRestoreRows(null)
          }}
        >
          {restoreRows ? (
            <BackupCatalogPanel
              items={restoreItems}
              selected={restoreSelected}
              disabled={busy}
              onToggle={(id, checked) => {
                setRestoreSelected((prev) => {
                  const next = new Set(prev)
                  if (checked) next.add(id)
                  else next.delete(id)
                  return next
                })
              }}
            />
          ) : null}
          <p>{t('settings.cloud.backup.restoreConfirm')}</p>
          {status ? <Notice>{status}</Notice> : null}
        </Modal>
      ) : null}

      {deleteId ? (
        <Modal
          title={t('settings.cloud.backup.delete')}
          confirmLabel={t('settings.cloud.backup.delete')}
          danger
          busy={busy}
          lockCancelWhileBusy
          onConfirm={() => {
            const id = deleteId
            void (async () => {
              workLockRef.current = true
              setBusy(true)
              setLocalError('')
              report({ phase: 'delete' })
              try {
                await cloudDeleteBackupSnapshot(id)
                setDeleteId(null)
                setStatus('')
                onMessage?.(t('settings.cloud.backup.deleteOk'))
                await refresh()
              } catch (err) {
                setDeleteId(null)
                fail(err)
              } finally {
                workLockRef.current = false
                setBusy(false)
              }
            })()
          }}
          onCancel={() => {
            if (workLockRef.current) return
            setDeleteId(null)
          }}
        >
          <p>{t('settings.cloud.backup.deleteConfirm')}</p>
          {status ? <Notice>{status}</Notice> : null}
        </Modal>
      ) : null}
    </div>
  )
}
