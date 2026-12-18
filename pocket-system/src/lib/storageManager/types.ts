import type {
  StorageItemAction,
  StorageItemGroup,
  StorageItemKind,
} from './ids.ts'

export type StorageItem = {
  id: string
  kind: StorageItemKind
  group: StorageItemGroup
  action: StorageItemAction
  sourceId: string
  /** Disk bytes. RAM rows are null — do not invent per-model MB. */
  bytes: number | null
  titleKey?: string
  title?: string
  hintKey?: string
}

export type NativeDiskItem = {
  kind: StorageItemKind
  id: string
  bytes: number
}

export type StorageInventory = {
  items: StorageItem[]
  /** Browser origin quota. Omit on Android native (filesDir is not in this number). */
  webQuota: { used: number; quota: number } | null
  ram: {
    available: boolean
    totalRamMb: number
    availMb: number
    processPssMb: number
  } | null
}

export type StorageAppRow = {
  id: string
  name: string
  archivedAt?: number
}
