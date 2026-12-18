import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { recordAndKeepMessage } from '../lib/diagnostics/userFacingError.ts'
import { onDeviceTestErrorFromUnknown } from '../lib/ondevice/testError.ts'
import { useT } from '../lib/i18n/react'
import {
  contributedPackById,
  loadContributedPrefs,
  type ContributedPack,
} from '../lib/ondevice/contributedPacks.ts'
import {
  subscribeContributedPacks,
  syncContributedPacksFromNative,
} from '../lib/capability/contributedPackRuntime.ts'
import {
  cancelOnDevicePackDownload,
  removeOnDevicePack,
} from '../lib/ondevice/packDownload.ts'
import { queueOnDevicePackDownload } from '../lib/ondevice/setupQueue.ts'
import { noteModuleInstalled, uninstallModule } from '../lib/capability/modules/index.ts'
import { PackSourceLinks } from './PackSourceLinks'
import { SettingsActionRow } from './SettingsActionRow'
import { SettingsGroup } from './SettingsGroup'

type Busy = { packId: string; received: number; total: number } | null

function formatMb(bytes: number): number {
  return Math.max(1, Math.round(bytes / (1024 * 1024)))
}

function Group(props: { title?: string; footer?: ReactNode; children?: ReactNode }) {
  return (
    <SettingsGroup title={props.title} footer={props.footer}>
      {props.children}
    </SettingsGroup>
  )
}

function Row(props: {
  title: string
  preview: string
  busy: boolean
  busyLabel: string
  danger: boolean
  onClick: () => void
}) {
  return (
    <SettingsActionRow
      title={props.title}
      preview={props.preview}
      busy={props.busy}
      busyLabel={props.busyLabel}
      danger={props.danger}
      onClick={props.onClick}
    />
  )
}

function Links(props: { pocket: string; original: string }) {
  return <PackSourceLinks pocket={props.pocket} original={props.original} />
}

export function EnginePackSettings({ moduleId }: { moduleId: string }) {
  const row = contributedPackById(moduleId)
  const t = useT()
  const [prefs, setPrefs] = useState(() =>
    loadContributedPrefs(row?.storageKey ?? ''),
  )
  const [busy, setBusy] = useState<Busy>(null)
  const [error, setError] = useState('')

  const refresh = useCallback(() => {
    const current = contributedPackById(moduleId)
    if (!current) return
    syncContributedPacksFromNative()
    setPrefs(loadContributedPrefs(current.storageKey))
  }, [moduleId])

  useEffect(() => {
    const current = contributedPackById(moduleId)
    if (!current) return
    refresh()
    const onChange = () => refresh()
    window.addEventListener(current.changeEvent, onChange)
    const unsub = subscribeContributedPacks((ev) => {
      if (ev.event === 'progress' && ev.packId) {
        setBusy({
          packId: ev.packId,
          received: ev.received ?? 0,
          total: ev.total ?? 0,
        })
      }
      if (ev.event === 'done' && ev.packId) {
        noteModuleInstalled(ev.packId)
        setBusy(null)
        refresh()
      }
      if (ev.event === 'error') {
        setBusy(null)
        setError(
          recordAndKeepMessage(
            { message: ev.error, detail: ev.detail },
            t('settings.ondevice.downloadFailed'),
            {
              kind: 'host',
              tags: ['settings', current.diagnosticTag],
              uiMessage: onDeviceTestErrorFromUnknown(
                { message: ev.error, detail: ev.detail },
                t('settings.ondevice.downloadFailed'),
              ),
            },
          ),
        )
      }
    })
    return () => {
      window.removeEventListener(current.changeEvent, onChange)
      unsub()
    }
  }, [moduleId, refresh, t])

  if (!row?.Panel) return null
  const Panel = row.Panel
  return (
    <Panel
      title={t(row.groupTitleKey)}
      hint={t(row.hintKey)}
      engineHint={t(row.engineHintKey)}
      cancelLabel={t(row.cancelKey)}
      installedLabel={t('settings.ondevice.engineInstalled')}
      removeTitle={(name) => t('settings.ondeviceDetect.removePack', { name })}
      error={error}
      packs={[packView(row, prefs.installedPackIds, busy, t)]}
      onAction={(id) => onAction(row, id, prefs.installedPackIds, busy, setError, refresh, t)}
      Group={Group}
      Row={Row}
      Links={Links}
    />
  )
}

function packView(
  row: ContributedPack,
  installedIds: readonly string[],
  busy: Busy,
  t: (key: string, params?: { mb: string }) => string,
) {
  const pocket = row.files[0]?.url ?? ''
  return {
    id: row.id,
    title: t(row.titleKey),
    preview: t(row.sizeHintKey, { mb: String(formatMb(row.bytes)) }),
    pocket,
    original: row.originalUrl,
    installed: installedIds.includes(row.id),
    downloading: busy?.packId === row.id,
  }
}

function onAction(
  row: ContributedPack,
  id: string,
  installedIds: readonly string[],
  busy: Busy,
  setError: (value: string) => void,
  refresh: () => void,
  t: (key: string) => string,
) {
  setError('')
  const downloading = busy?.packId === id
  const installed = installedIds.includes(id)
  try {
    if (downloading) cancelOnDevicePackDownload(id)
    else if (installed) {
      removeOnDevicePack(id)
      uninstallModule(id)
      refresh()
    } else {
      queueOnDevicePackDownload(id)
    }
  } catch (err) {
    setError(
      recordAndKeepMessage(err, t('settings.ondevice.downloadFailed'), {
        kind: 'host',
        tags: ['settings', row.diagnosticTag],
        uiMessage: onDeviceTestErrorFromUnknown(err, t('settings.ondevice.downloadFailed')),
      }),
    )
  }
}
