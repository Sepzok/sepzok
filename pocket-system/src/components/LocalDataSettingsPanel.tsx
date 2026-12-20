import { PERSONAL_WEB } from '../lib/personalWeb.ts'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Modal } from './Modal'
import { Notice } from './Notice'
import { SettingsActionRow } from './SettingsActionRow'
import { SettingsGroup } from './SettingsGroup'
import { SettingsPendingRow } from './SettingsPendingRow'
import { SettingsToggleRow } from './SettingsToggleRow'
import { BackupCatalogPanel } from './BackupCatalogPanel'
import { useT } from '../lib/i18n/react'
import { formatUnknownError } from '../lib/cloud/index.ts'
import {
  buildUserBackup,
  formatUserBackupProgress,
  parseUserBackup,
  restoreUserBackup,
  type UserBackupDocument,
  type UserBackupProgress,
} from '../lib/cloud/userBackup.ts'
import {
  catalogFromBackupDoc,
  defaultBackupSelection,
  filterBackupDoc,
  type BackupCatalogItem,
} from '../lib/cloud/backupCatalog.ts'
import { openBinaryBackup, saveBinaryBackup } from '../lib/cloud/binaryBundle.ts'
import { isIosShell } from '../lib/a2hs.ts'
import { backupFileName } from '../lib/localBackup.ts'
import {
  applyAppStorageMutation,
  clearAppStorage,
  listApps,
} from '../lib/db.ts'
import { installOrUpdateFromPackage } from '../lib/appsDedupe.ts'
import { clearLocalData } from '../lib/clearLocalData.ts'

interface Props {
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}

export function LocalDataSettingsPanel({ onMessage, onError }: Props) {
  const t = useT()
  const fileRef = useRef<HTMLInputElement>(null)
  const workLockRef = useRef(false)
  const [appCount, setAppCount] = useState<number | null>(null)
  const [includeHostSettings, setIncludeHostSettings] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [localError, setLocalError] = useState('')
  const [clearOpen, setClearOpen] = useState(false)
  const [importBundle, setImportBundle] = useState<
    | null
    | Awaited<ReturnType<typeof openBinaryBackup>>
  >(null)
  const [exportDoc, setExportDoc] = useState<UserBackupDocument | null>(null)
  const [exportSelected, setExportSelected] = useState<Set<string>>(new Set())
  const [importSelected, setImportSelected] = useState<Set<string>>(new Set())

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
    const apps = await listApps()
    setAppCount(apps.length)
  }

  useEffect(() => {
    void refresh().catch((err) => fail(err))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onError])

  const exportItems = useMemo(
    () => (exportDoc ? catalogFromBackupDoc(exportDoc) : []),
    [exportDoc],
  )
  const importItems = useMemo(() => {
    if (!importBundle) return []
    const items: BackupCatalogItem[] = importBundle.manifest.apps.map((app) => ({
      id: app.file,
      category: 'apps',
      title: app.name,
      bytes: app.sizeBytes + (app.attachmentBytes ?? 0),
    }))
    if (importBundle.manifest.host) {
      items.push({
        id: importBundle.manifest.host.file,
        category: 'settings',
        title: t('settings.localData.catalog.settings'),
        bytes: importBundle.manifest.host.sizeBytes,
      })
    }
    return items
  }, [importBundle, t])

  const saveExport = async (build: Parameters<typeof saveBinaryBackup>[1]) => {
    const saved = await saveBinaryBackup(backupFileName(), build, report)
    setStatus('')
    onMessage?.(
      saved.where === 'downloads'
        ? t('settings.localData.exportOkAt', {
            where: isIosShell()
              ? t('settings.localData.exportWhereIos')
              : t('settings.localData.exportWhereDownloads'),
            name: saved.name,
          })
        : t('settings.localData.exportOkBrowser', { name: saved.name }),
    )
  }

  const runRestore = async (
    doc: Awaited<ReturnType<typeof parseUserBackup>>,
  ) => {
    const { restored } = await restoreUserBackup(doc, {
      installOrUpdateFromPackage,
      clearAppStorage,
      applyAppStorageMutation,
      onProgress: report,
    })
    await refresh()
    onMessage?.(t('settings.localData.importOk', { count: String(restored) }))
  }

  return (
    <div className="settings-stack">
      {status ? <Notice>{status}</Notice> : null}
      {localError ? <Notice tone="error">{localError}</Notice> : null}

      {!PERSONAL_WEB && <>
      <SettingsGroup
        footer={
          <span className="settings-stable-footer">
            {appCount === 0 ? t('settings.localData.empty') : '\u00a0'}
          </span>
        }
      >
        {appCount === null ? (
          <SettingsPendingRow />
        ) : (
          <SettingsActionRow
            title={t('settings.localData.restoreFromBackup')}
            disabled={busy || appCount > 0}
            onClick={() => fileRef.current?.click()}
          />
        )}
      </SettingsGroup>

      <SettingsGroup footer={t('settings.localData.hint')}>
        <SettingsToggleRow
          title={t('settings.localData.includeHostSettings')}
          hint={t('settings.localData.includeHostSettingsHint')}
          checked={includeHostSettings}
          disabled={busy}
          onChange={setIncludeHostSettings}
        />
        <SettingsActionRow
          title={t('settings.localData.export')}
          disabled={busy}
          busy={busy && !importBundle && !exportDoc && !clearOpen}
          busyLabel={status || undefined}
          onClick={() => {
            void (async () => {
              workLockRef.current = true
              setBusy(true)
              setLocalError('')
              try {
                const apps = await listApps()
                const doc = await buildUserBackup([], {
                  includeHostSettings,
                  onProgress: report,
                })
                doc.apps = apps.map(app=>({
                  localAppId:app.id,package:{app:{id:app.id,name:app.name}},
                })) as UserBackupDocument['apps']
                const items = catalogFromBackupDoc(doc)
                setExportDoc(doc)
                setExportSelected(defaultBackupSelection(items))
                setStatus('')
              } catch (err) {
                fail(err)
              } finally {
                workLockRef.current = false
                setBusy(false)
              }
            })()
          }}
        />
        <SettingsActionRow
          title={t('settings.localData.import')}
          disabled={busy}
          onClick={() => fileRef.current?.click()}
        />
        <input
          ref={fileRef}
          type="file"
          accept=".zip,application/zip"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            void (async () => {
              workLockRef.current = true
              setBusy(true)
              setLocalError('')
              try {
                const bundle = await openBinaryBackup(file)
                const { manifest } = bundle
                setStatus('')
                setImportBundle(bundle)
                const ids = manifest.apps.map((app) => app.file)
                if (manifest.host) ids.push(manifest.host.file)
                setImportSelected(defaultBackupSelection(
                  ids.map((id) => ({ id, category: 'apps', title: id })),
                ))
              } catch (err) {
                const code =
                  err && typeof err === 'object' && 'code' in err
                    ? String((err as { code?: string }).code)
                    : ''
                if (code === 'backup_retired') {
                  fail(new Error(t('settings.localData.retiredBackup')))
                } else {
                  fail(err)
                }
              } finally {
                workLockRef.current = false
                setBusy(false)
              }
            })()
          }}
        />
      </SettingsGroup>

      </>}
      <SettingsGroup>
        <SettingsActionRow
          title={t('settings.ai.localData.clear')}
          preview={t('settings.ai.localData.hint')}
          danger
          onClick={() => setClearOpen(true)}
        />
      </SettingsGroup>

      {exportDoc ? (
        <Modal
          title={t('settings.localData.catalogTitle')}
          confirmLabel={t('settings.localData.catalogConfirm')}
          busy={busy}
          lockCancelWhileBusy
          onConfirm={() => {
            const selected = exportSelected
            void (async () => {
              workLockRef.current = true
              setBusy(true)
              setLocalError('')
              try {
                const chosen=(await listApps()).filter(app=>selected.has('app:'+app.id))
                // Package bytes travel with their selected app.
                const selection=new Set(selected)
                for(const app of chosen)selection.add('play:'+app.id)
                await saveExport(async writeAttachment => {
                  const data = await buildUserBackup(chosen, { includeHostSettings, onProgress: report, writeAttachment })
                  return filterBackupDoc(data, selection) as UserBackupDocument
                })
                setExportDoc(null)
              } catch (err) {
                fail(err)
              } finally {
                workLockRef.current = false
                setBusy(false)
              }
            })()
          }}
          onCancel={() => {
            if (workLockRef.current) return
            setExportDoc(null)
          }}
        >
          <BackupCatalogPanel
            items={exportItems}
            selected={exportSelected}
            disabled={busy}
            onToggle={(id, checked) => {
              setExportSelected((prev) => {
                const next = new Set(prev)
                if (checked) next.add(id)
                else next.delete(id)
                return next
              })
            }}
          />
          {status ? <Notice>{status}</Notice> : null}
        </Modal>
      ) : null}

      {importBundle ? (
        <Modal
          title={t('settings.localData.importTitle')}
          confirmLabel={t('settings.localData.restoreCatalogConfirm')}
          busy={busy}
          confirmDisabled={importSelected.size === 0}
          lockCancelWhileBusy
          onConfirm={() => {
            const bundle = importBundle
            const selected = importSelected
            if (selected.size === 0) return
            void (async () => {
              workLockRef.current = true
              setBusy(true)
              setLocalError('')
              try {
                await runRestore(await bundle.select(selected))
                setImportBundle(null)
                setStatus('')
              } catch (err) {
                setImportBundle(null)
                fail(err)
              } finally {
                workLockRef.current = false
                setBusy(false)
              }
            })()
          }}
          onCancel={() => {
            if (workLockRef.current) return
            setImportBundle(null)
          }}
        >
          <BackupCatalogPanel
            items={importItems}
            selected={importSelected}
            disabled={busy}
            onToggle={(id, checked) => {
              setImportSelected((prev) => {
                const next = new Set(prev)
                if (checked) next.add(id)
                else next.delete(id)
                return next
              })
            }}
          />
          <p>{t('settings.localData.importConfirmBody')}</p>
          {status ? <Notice>{status}</Notice> : null}
        </Modal>
      ) : null}

      {clearOpen ? (
        <Modal
          title={t('settings.clear.title')}
          confirmLabel={t('settings.clear.confirm')}
          danger
          onConfirm={() => {
            setClearOpen(false)
            void (async () => {
              setBusy(true)
              setLocalError('')
              try {
                await clearLocalData()
                await refresh()
                setStatus('')
                onMessage?.(t('settings.clear.done'))
              } catch (err) {
                fail(err)
              } finally {
                setBusy(false)
              }
            })()
          }}
          onCancel={() => setClearOpen(false)}
        >
          <p>{t('settings.clear.body')}</p>
        </Modal>
      ) : null}
    </div>
  )
}
