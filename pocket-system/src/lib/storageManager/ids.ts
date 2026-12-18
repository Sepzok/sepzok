export const STORAGE_ITEM_KINDS = [
  'ram-llm',
  'ram-asr',
  'ram-tts',
  'ram-image',
  'tts-cache',
  'app-data',
  'llm-pack',
  'speech-pack',
  'speech-engine',
  'emotion-engine',
  'image-pack',
  'image-engine',
  'ocr-pack',
  'ocr-engine',
  'detect-pack',
  'decision-pack',
  'llm-engine',
  'asset-kit-core',
] as const

export type StorageItemKind = (typeof STORAGE_ITEM_KINDS)[number]

export type StorageItemGroup = 'ram' | 'disk'
export type StorageItemAction = 'unload' | 'clear'

const KIND_SET = new Set<string>(STORAGE_ITEM_KINDS)

export function isStorageItemKind(value: string): value is StorageItemKind {
  return KIND_SET.has(value)
}

export function storageItemGroup(kind: StorageItemKind): StorageItemGroup {
  return kind.startsWith('ram-') ? 'ram' : 'disk'
}

export function storageItemAction(kind: StorageItemKind): StorageItemAction {
  return storageItemGroup(kind) === 'ram' ? 'unload' : 'clear'
}

export function storageItemId(kind: StorageItemKind, sourceId: string): string {
  return `${kind}:${sourceId}`
}

export function parseStorageItemId(
  id: string,
): { kind: StorageItemKind; sourceId: string } | null {
  const sep = id.indexOf(':')
  if (sep <= 0) return null
  const kind = id.slice(0, sep)
  const sourceId = id.slice(sep + 1)
  if (!sourceId || !isStorageItemKind(kind)) return null
  return { kind, sourceId }
}
