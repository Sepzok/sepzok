import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
import {
  BUILTIN_PAGE_THEME,
  parsePageTheme,
  serializePageTheme,
  type PageTheme,
} from './theme.ts'

const STORAGE_KEY = 'sepzok.pageTheme.default'

let memoryDefault: PageTheme | null = null

function readStorage(): string | null {
  try {
    if (typeof localStorage === 'undefined') return null
    return hostStorageGet(STORAGE_KEY)
  } catch {
    return null
  }
}

function writeStorage(raw: string): void {
  try {
    if (typeof localStorage === 'undefined') return
    hostStorageSet(STORAGE_KEY, raw)
  } catch {
    /* quota / private mode — memory still holds the publish */
  }
}

/** Create-time starter only. Not used when materializing an existing app. */
export function starterPageTheme(): PageTheme {
  if (memoryDefault) return memoryDefault
  const stored = readStorage()
  if (!stored) return BUILTIN_PAGE_THEME
  try {
    memoryDefault = parsePageTheme(stored)
    return memoryDefault
  } catch {
    return BUILTIN_PAGE_THEME
  }
}

export function publishPageTheme(theme: PageTheme): PageTheme {
  const checked = parsePageTheme(serializePageTheme(theme), { requireFormat: true })
  memoryDefault = checked
  writeStorage(serializePageTheme(checked))
  return checked
}

/** Tests only. */
export function resetPageThemeStoreForTests(): void {
  memoryDefault = null
  try {
    if (typeof localStorage !== 'undefined') hostStorageRemove(STORAGE_KEY)
  } catch {
    /* ignore */
  }
}
