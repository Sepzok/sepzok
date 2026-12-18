/**
 * Pack rows contributed by on-device engine plugins through the generated
 * capability index. Download URLs are built from each row's public files
 * plus the official path segment the row names.
 */
import type { ReactNode } from 'react'
import { PLUGIN_CAPABILITY_ROWS } from '../capability/modules/pluginCapabilityRows.assembled.ts'
import { dropBlockedOfficialUrls } from '../cloud/officialNetwork.ts'
import { pocketHostedPackUrl } from '../cloud/pocketPackHost.ts'
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'

export type ContributedSettingsPack = {
  id: string
  title: string
  preview: string
  pocket: string
  original: string
  installed: boolean
  downloading: boolean
}

export type ContributedSettingsProps = {
  title: string
  hint: string
  engineHint: string
  cancelLabel: string
  installedLabel: string
  removeTitle: (name: string) => string
  error: string
  packs: readonly ContributedSettingsPack[]
  onAction: (id: string) => void
  Group: (props: { title?: string; footer?: ReactNode; children?: ReactNode }) => ReactNode
  Row: (props: {
    title: string
    preview: string
    busy: boolean
    busyLabel: string
    danger: boolean
    onClick: () => void
  }) => ReactNode
  Links: (props: { pocket: string; original: string }) => ReactNode
}

export type ContributedPackFile = {
  path: string
  sha256: string
  bytes: number
  url: string
}

export type ContributedPack = {
  id: string
  packId: string
  slot: string
  kind: string
  titleKey: string
  dependsOnPackIds: readonly string[]
  nativeChannel: string
  desktopPath: string
  nativeEvent: string
  changeEvent: string
  storageKey: string
  officialPath: string
  connectionId: string
  originalUrl: string
  files: readonly ContributedPackFile[]
  bytes: number
  enableToggle: boolean
  errorCode: string
  needInstalledKey: string
  needEngineKey: string
  groupTitleKey: string
  hintKey: string
  sizeHintKey: string
  engineHintKey: string
  cancelKey: string
  diagnosticTag: string
  space: string
  tokenizer: { id: string; url: string; kind: string } | null
  readResult: (body: Record<string, unknown>, packId: string) => unknown
  Panel: (props: ContributedSettingsProps) => ReactNode
}

type Prefs = { installedPackIds: string[] }

function text(row: Record<string, unknown>, key: string): string | null {
  const value = row[key]
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function readFiles(raw: unknown): { path: string; sha256: string; bytes: number }[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null
  const files: { path: string; sha256: string; bytes: number }[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') return null
    const file = item as Record<string, unknown>
    if (
      typeof file.path !== 'string' ||
      typeof file.sha256 !== 'string' ||
      typeof file.bytes !== 'number'
    ) {
      return null
    }
    files.push({ path: file.path, sha256: file.sha256, bytes: file.bytes })
  }
  return files
}

function readTokenizer(
  raw: unknown,
): { id: string; url: string; kind: string } | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as Record<string, unknown>
  const id = text(row, 'id')
  const url = text(row, 'url')
  const kind = text(row, 'kind')
  if (!id || !url || !kind) return null
  return { id, url, kind }
}

function readPack(raw: unknown): ContributedPack | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as Record<string, unknown>
  const id = text(row, 'id')
  const packId = text(row, 'packId')
  const slot = text(row, 'slot')
  const kind = text(row, 'kind')
  const titleKey = text(row, 'titleKey')
  const nativeChannel = text(row, 'nativeChannel')
  const desktopPath = text(row, 'desktopPath')
  const nativeEvent = text(row, 'nativeEvent')
  const changeEvent = text(row, 'changeEvent')
  const storageKey = text(row, 'storageKey')
  const officialPath = text(row, 'officialPath')
  const connectionId = text(row, 'connectionId')
  const originalUrl = text(row, 'originalUrl')
  const errorCode = text(row, 'errorCode')
  const needInstalledKey = text(row, 'needInstalledKey')
  const needEngineKey = text(row, 'needEngineKey')
  const groupTitleKey = text(row, 'groupTitleKey')
  const hintKey = text(row, 'hintKey')
  const sizeHintKey = text(row, 'sizeHintKey')
  const engineHintKey = text(row, 'engineHintKey')
  const cancelKey = text(row, 'cancelKey')
  const diagnosticTag = text(row, 'diagnosticTag')
  const space = text(row, 'space')
  const files = readFiles(row.files)
  if (
    !id ||
    !packId ||
    !slot ||
    !kind ||
    !titleKey ||
    !nativeChannel ||
    !desktopPath ||
    !nativeEvent ||
    !changeEvent ||
    !storageKey ||
    !officialPath ||
    !connectionId ||
    !originalUrl ||
    !errorCode ||
    !needInstalledKey ||
    !needEngineKey ||
    !groupTitleKey ||
    !hintKey ||
    !sizeHintKey ||
    !engineHintKey ||
    !cancelKey ||
    !diagnosticTag ||
    !space ||
    !files
  ) {
    return null
  }
  if (typeof row.enableToggle !== 'boolean') return null
  if (typeof row.readResult !== 'function' || typeof row.Panel !== 'function') return null
  if (
    !Array.isArray(row.dependsOnPackIds) ||
    row.dependsOnPackIds.some((item) => typeof item !== 'string')
  ) {
    return null
  }
  let tokenizer: ContributedPack['tokenizer'] = null
  if (row.tokenizer != null) {
    tokenizer = readTokenizer(row.tokenizer)
    if (!tokenizer) return null
  }
  const hosted = files.map((file) => ({
    ...file,
    url: pocketHostedPackUrl(officialPath, packId, file.path),
  }))
  return {
    id,
    packId,
    slot,
    kind,
    titleKey,
    dependsOnPackIds: row.dependsOnPackIds,
    nativeChannel,
    desktopPath,
    nativeEvent,
    changeEvent,
    storageKey,
    officialPath,
    connectionId,
    originalUrl,
    files: hosted,
    bytes: hosted.reduce((sum, file) => sum + file.bytes, 0),
    enableToggle: row.enableToggle,
    errorCode,
    needInstalledKey,
    needEngineKey,
    groupTitleKey,
    hintKey,
    sizeHintKey,
    engineHintKey,
    cancelKey,
    diagnosticTag,
    space,
    tokenizer,
    readResult: row.readResult as ContributedPack['readResult'],
    Panel: row.Panel as ContributedPack['Panel'],
  }
}

export function contributedPacksFrom(rows: readonly unknown[]): ContributedPack[] {
  const out: ContributedPack[] = []
  for (const row of rows) {
    const pack = readPack(row)
    if (pack) out.push(pack)
  }
  return out
}

let cached: ContributedPack[] | null = null

export function contributedPackRows(): ContributedPack[] {
  if (!cached) {
    cached = contributedPacksFrom(PLUGIN_CAPABILITY_ROWS as readonly unknown[])
  }
  return cached
}

export function contributedPackById(id: string): ContributedPack | undefined {
  const wanted = id.trim()
  if (!wanted) return undefined
  return contributedPackRows().find((row) => row.id === wanted)
}

export function contributedPackForConnection(connectionId: string): ContributedPack | undefined {
  const wanted = connectionId.trim()
  if (!wanted) return undefined
  return contributedPackRows().find((row) => row.connectionId === wanted)
}

export function contributedTokenizerById(id: string): {
  id: string
  url: string
  kind: string
  pack: ContributedPack
} | null {
  const wanted = id.trim()
  if (!wanted) return null
  for (const pack of contributedPackRows()) {
    if (pack.tokenizer?.id === wanted) return { ...pack.tokenizer, pack }
  }
  return null
}

export function contributedKindForPackId(id: string): string | null {
  const pack = contributedPackById(id)
  if (pack) return pack.kind
  return contributedTokenizerById(id)?.kind ?? null
}

export function downloadUrlsForContributedPack(pack: ContributedPack): string[] {
  return dropBlockedOfficialUrls(pack.files.map((file) => file.url))
}

/** Null when this id is not a contributed pack or tokenizer. */
export function contributedDownloadUrls(packId: string): string[] | null {
  const pack = contributedPackById(packId)
  if (pack) return downloadUrlsForContributedPack(pack)
  const tokenizer = contributedTokenizerById(packId)
  if (!tokenizer) return null
  return tokenizer.url ? [tokenizer.url] : []
}

export function contributedEventName(packId: string): string | null {
  const pack = contributedPackById(packId)
  if (pack) return pack.nativeEvent
  return contributedTokenizerById(packId)?.pack.nativeEvent ?? null
}

export function contributedChangeEvents(): string[] {
  return [...new Set(contributedPackRows().map((row) => row.changeEvent))]
}

function knownIds(storageKey: string): Set<string> {
  return new Set(
    contributedPackRows()
      .filter((row) => row.storageKey === storageKey)
      .map((row) => row.id),
  )
}

function emit(eventName: string): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(eventName))
}

export function loadContributedPrefs(storageKey: string): Prefs {
  const known = knownIds(storageKey)
  let raw: unknown
  try {
    const stored = hostStorageGet(storageKey)
    raw = stored ? JSON.parse(stored) : null
  } catch {
    raw = null
  }
  const ids =
    raw && typeof raw === 'object' && Array.isArray((raw as Prefs).installedPackIds)
      ? (raw as Prefs).installedPackIds.filter(
          (id): id is string => typeof id === 'string' && known.has(id),
        )
      : []
  return { installedPackIds: [...new Set(ids)] }
}

function save(row: ContributedPack, prefs: Prefs): void {
  hostStorageSet(row.storageKey, JSON.stringify(prefs))
  emit(row.changeEvent)
}

export function markContributedPackInstalled(packId: string): void {
  const row = contributedPackById(packId)
  if (!row) return
  const cur = loadContributedPrefs(row.storageKey)
  const id = packId.trim()
  save(row, { installedPackIds: [...new Set([...cur.installedPackIds, id])] })
}

export function markContributedPackRemoved(packId: string): void {
  const row = contributedPackById(packId)
  if (!row) return
  const cur = loadContributedPrefs(row.storageKey)
  save(row, {
    installedPackIds: cur.installedPackIds.filter((id) => id !== packId),
  })
}
