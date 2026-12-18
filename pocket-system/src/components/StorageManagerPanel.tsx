import { useCallback, useEffect, useMemo, useState } from 'react'
import { formatBackupSize } from '../lib/cloud/userBackup.ts'
import { recordAndKeepMessage } from '../lib/diagnostics/userFacingError.ts'
import { useT } from '../lib/i18n/react'
import { gatherStorageInventory } from '../lib/storageManager/inventory.ts'
import { isReplaceableFile } from '../lib/storageManager/summary.ts'
import { releaseStorageItems } from '../lib/storageManager/release.ts'
import type { StorageInventory, StorageItem } from '../lib/storageManager/types.ts'
import { Modal } from './Modal'
import { SettingsActionRow } from './SettingsActionRow'
import { SettingsGroup } from './SettingsGroup'
import { SettingsGroupItem } from './SettingsGroupItem'
import { SettingsNavRow } from './SettingsNavRow'
import { SettingsPendingRow } from './SettingsPendingRow'

function itemTitle(
  item: StorageItem,
  t: (key: string, vars?: Record<string, string>) => string,
): string {
  if (item.title?.trim()) return item.title.trim()
  if (item.titleKey) return t(item.titleKey)
  return item.sourceId
}

function itemKindLabel(
  item: StorageItem,
  t: (key: string, vars?: Record<string, string>) => string,
): string {
  if (item.hintKey) return t(item.hintKey)
  if (item.group === 'ram') return t('settings.storage.loaded')
  if (item.kind === 'llm-pack') return t('settings.storage.kind.llmPack')
  if (item.kind === 'tts-cache') return t('settings.storage.ttsCacheHint')
  if (item.kind === 'app-data') return t('settings.storage.appDataHint')
  return t('settings.storage.kind.pack')
}

function itemPreview(
  item: StorageItem,
  t: (key: string, vars?: Record<string, string>) => string,
): string {
  const size =
    item.bytes != null && item.bytes > 0 ? formatBackupSize(item.bytes) : ''
  const loaded = item.group === 'ram' ? t('settings.storage.loaded') : ''
  const hint = item.hintKey ? t(item.hintKey) : ''
  return [size || loaded, hint].filter(Boolean).join(' · ')
}

function confirmLabel(
  item: StorageItem,
  t: (key: string, vars?: Record<string, string>) => string,
): string {
  const title = itemTitle(item, t)
  const kind = itemKindLabel(item, t)
  if (kind && kind !== title) return `${title} · ${kind}`
  return title
}

export function StorageManagerPanel({
  onOpenMemoryPrefs,
}: {
  onOpenMemoryPrefs?: () => void
}) {
  const t = useT()
  const fail = useCallback(
    (err: unknown, fallback: string) =>
      recordAndKeepMessage(err, fallback, { kind: 'host', tags: ['settings', 'storage'] }),
    [],
  )
  const [inv, setInv] = useState<StorageInventory | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [selectMode, setSelectMode] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [pending, setPending] = useState<StorageItem[] | null>(null)

  const refresh = useCallback(async () => {
    try {
      const next = await gatherStorageInventory()
      setInv(next)
      setError('')
    } catch (err) {
      setError(fail(err, t('settings.storage.actionFailed')))
    }
  }, [fail, t])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const ramItems = useMemo(
    () => inv?.items.filter((row) => row.group === 'ram') ?? [],
    [inv],
  )
  const diskItems = useMemo(
    () => inv?.items.filter((row) => row.group === 'disk') ?? [],
    [inv],
  )

  const toggle = (id: string, checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const askRelease = (rows: StorageItem[]) => {
    if (!rows.length) return
    setPending(rows)
  }

  const confirmRelease = async () => {
    if (!pending?.length) return
    setBusy(true)
    setError('')
    try {
      await releaseStorageItems(pending.map((row) => row.id))
      setPending(null)
      setSelected(new Set())
      setSelectMode(false)
      await refresh()
    } catch (err) {
      setError(fail(err, t('settings.storage.actionFailed')))
    } finally {
      setBusy(false)
    }
  }

  const renderRow = (item: StorageItem) => {
    const title = itemTitle(item, t)
    const preview = itemPreview(item, t)
    const actionLabel =
      item.action === 'unload' ? t('settings.storage.unload') : t('settings.storage.clear')
    if (selectMode) {
      return (
        <label key={item.id} className="settings-check-row settings-storage-check">
          <input
            type="checkbox"
            className="legal-consent-checkbox"
            checked={selected.has(item.id)}
            disabled={busy}
            onChange={(e) => toggle(item.id, e.target.checked)}
          />
          <span className="settings-toggle-text">
            <span className="settings-toggle-title">{title}</span>
            {preview ? <span className="settings-toggle-hint">{preview}</span> : null}
          </span>
        </label>
      )
    }
    return (
      <SettingsActionRow
        key={item.id}
        title={title}
        preview={[preview, actionLabel].filter(Boolean).join(' · ')}
        disabled={busy}
        onClick={() => askRelease([item])}
        danger={item.action === 'clear'}
      />
    )
  }

  const pendingUnload = pending?.some((row) => row.action === 'unload') ?? false
  const pendingClear = pending?.some((row) => row.action === 'clear') ?? false
  const showMemoryNav = Boolean(onOpenMemoryPrefs)
  const ramStatus = inv?.ram
    ? `${t('settings.ondeviceMemory.availRam', {
        avail: String(Math.round(inv.ram.availMb)),
        total: String(Math.round(inv.ram.totalRamMb)),
      })}${
        inv.ram.processPssMb >= 0
          ? ` · ${t('settings.ondeviceMemory.processRam', {
              mb: String(Math.round(inv.ram.processPssMb)),
            })}`
          : ''
      }`
    : ''
  const diskStatus = inv?.webQuota
    ? t('settings.storage.webQuota', {
        used: formatBackupSize(inv.webQuota.used),
        quota: formatBackupSize(inv.webQuota.quota),
      })
    : ''

  return (
    <div className="settings-stack">
      {error ? <p className="settings-error">{error}</p> : null}

      <SettingsGroup>
        <SettingsActionRow
          title={selectMode ? t('settings.storage.selectDone') : t('settings.storage.select')}
          disabled={busy || !inv || inv.items.length === 0}
          onClick={() => {
            setSelectMode((on) => !on)
            setSelected(new Set())
          }}
        />
        {showMemoryNav ? (
          <SettingsNavRow
            title={t('settings.storage.autoNav')}
            preview={t('settings.storage.autoNavPreview')}
            onClick={onOpenMemoryPrefs!}
          />
        ) : null}
      </SettingsGroup>

      <SettingsGroup
        title={t('settings.storage.groupRam')}
        footer={
          <span className="settings-stable-footer">{ramStatus || '\u00a0'}</span>
        }
      >
        {inv == null ? (
          <SettingsPendingRow />
        ) : ramItems.length > 0 ? (
          ramItems.map(renderRow)
        ) : (
          <SettingsGroupItem>
            <div className="settings-status-block">
              <p className="settings-section-preview">{t('settings.storage.emptyRam')}</p>
            </div>
          </SettingsGroupItem>
        )}
      </SettingsGroup>

      <SettingsGroup
        title={t('settings.storage.groupDisk')}
        footer={
          diskStatus || diskItems.length === 0 ? (
            <>
              {diskStatus ? <p>{diskStatus}</p> : null}
              {diskItems.length === 0 ? <p>{t('settings.storage.emptyDisk')}</p> : null}
            </>
          ) : undefined
        }
      >
        {diskItems.map(renderRow)}
      </SettingsGroup>

      {selectMode && selected.size > 0 ? (
        <div className="settings-storage-footer">
          <SettingsActionRow
            title={t('settings.storage.releaseSelected', { count: String(selected.size) })}
            disabled={busy}
            danger
            onClick={() => {
              const rows = inv?.items.filter((row) => selected.has(row.id)) ?? []
              askRelease(rows)
            }}
          />
        </div>
      ) : null}

      {pending ? (
        <Modal
          className="decision-surface"
          title={t('settings.storage.confirmTitle')}
          confirmLabel={t('settings.storage.confirm')}
          danger={pendingClear}
          busy={busy}
          onConfirm={() => void confirmRelease()}
          onCancel={() => {
            if (!busy) setPending(null)
          }}
        >
          <ul className="settings-storage-confirm-list">
            {pending.map((row) => (
              <li key={row.id}>{confirmLabel(row, t)}</li>
            ))}
          </ul>
          {pendingUnload ? <p>{t('settings.storage.confirmUnload')}</p> : null}
          {pending.some(isReplaceableFile) ? <p>{t('settings.storage.confirmClear')}</p> : null}
          {pending.some((row) => row.kind === 'app-data') ? (
            <p>{t('settings.storage.confirmAppData')}</p>
          ) : null}
        </Modal>
      ) : null}
    </div>
  )
}
