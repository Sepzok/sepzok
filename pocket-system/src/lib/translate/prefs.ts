import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
export type TranslatePref = 'auto' | 'offline' | 'online'

const STORAGE_KEY = 'sepzok.translate.v1'

export type TranslatePrefs = {
  /** Call-time pick. auto = offline if 0.8B ready, else online. Never hop after failure. */
  engine: TranslatePref
}

export function loadTranslatePrefs(): TranslatePrefs {
  if (typeof localStorage === 'undefined') return { engine: 'auto' }
  try {
    const raw = hostStorageGet(STORAGE_KEY)
    if (!raw) return { engine: 'auto' }
    const parsed = JSON.parse(raw) as Partial<TranslatePrefs>
    if (parsed.engine === 'offline' || parsed.engine === 'online') {
      return { engine: parsed.engine }
    }
    return { engine: 'auto' }
  } catch {
    return { engine: 'auto' }
  }
}

export function saveTranslatePrefs(prefs: TranslatePrefs): void {
  if (typeof localStorage === 'undefined') return
  hostStorageSet(STORAGE_KEY, JSON.stringify({ engine: prefs.engine }))
}
