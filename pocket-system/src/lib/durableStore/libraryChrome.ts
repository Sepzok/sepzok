import { APP_CATEGORIES_KEY } from '../libraryOrg.ts'
import { LAST_SESSION_KEY } from '../lastSession.ts'
import { RECENT_APPS_KEY } from '../recentApps.ts'
import {
  hydrateFavoriteAppIds,
  listFavoriteAppIds,
} from '../library/favoriteApps.ts'
import {
  loadHomeBrowseMode,
  parseHomeBrowseMode,
  saveHomeBrowseMode,
} from '../library/homeBrowseMode.ts'
import {
  loadHomeScope,
  parseHomeScope,
  saveHomeScope,
} from '../library/homeScope.ts'
import {
  hydrateIconOrder,
  loadIconOrder,
} from '../library/iconOrder.ts'
import { durableTreeIfReady } from './runtime.ts'
import type { DurableTree } from './tree.ts'
import type { LibraryChrome } from './types.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'

function readLsLibrary(): LibraryChrome {
  let categories: string[] = []
  let recentAppIds: string[] = []
  let lastSession: string | null = null
  try {
    const catRaw = hostStorageGet(APP_CATEGORIES_KEY)
    const parsed = catRaw ? JSON.parse(catRaw) : []
    categories = Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string')
      : []
  } catch {
    categories = []
  }
  try {
    const recRaw = hostStorageGet(RECENT_APPS_KEY)
    const parsed = recRaw ? JSON.parse(recRaw) : []
    recentAppIds = Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string')
      : []
  } catch {
    recentAppIds = []
  }
  try {
    lastSession = hostStorageGet(LAST_SESSION_KEY)
  } catch {
    lastSession = null
  }
  const iconOrder = loadIconOrder()
  const favoriteAppIds = listFavoriteAppIds()
  const homeBrowseMode = loadHomeBrowseMode()
  const homeScope = loadHomeScope()
  return {
    categories,
    recentAppIds,
    favoriteAppIds,
    homeBrowseMode,
    homeScope,
    lastSession,
    ...(iconOrder.length ? { iconOrder } : {}),
  }
}

export async function hydrateLibraryChrome(tree: DurableTree): Promise<void> {
  const chrome = await tree.readLibrary()
  try {
    if (Array.isArray(chrome.categories)) {
      hostStorageSet(APP_CATEGORIES_KEY, JSON.stringify(chrome.categories))
    }
    if (Array.isArray(chrome.recentAppIds)) {
      hostStorageSet(RECENT_APPS_KEY, JSON.stringify(chrome.recentAppIds))
    }
    if (Array.isArray(chrome.favoriteAppIds)) {
      hydrateFavoriteAppIds(chrome.favoriteAppIds)
    }
    if (chrome.homeBrowseMode === 'chrono' || chrome.homeBrowseMode === 'category') {
      saveHomeBrowseMode(parseHomeBrowseMode(chrome.homeBrowseMode))
    }
    if (
      chrome.homeScope === 'mine' ||
      chrome.homeScope === 'local' ||
      chrome.homeScope === 'linked' ||
      chrome.homeScope === 'cloud'
    ) {
      saveHomeScope(parseHomeScope(chrome.homeScope))
    }
    if (typeof chrome.lastSession === 'string') {
      hostStorageSet(LAST_SESSION_KEY, chrome.lastSession)
    } else if (chrome.lastSession === null) {
      hostStorageRemove(LAST_SESSION_KEY)
    }
    if (Array.isArray(chrome.iconOrder) && chrome.iconOrder.length > 0) {
      hydrateIconOrder(chrome.iconOrder)
    }
  } catch {
    /* private mode */
  }
}

export async function persistLibraryChrome(): Promise<void> {
  const tree = await durableTreeIfReady(true)
  if (!tree) return
  await tree.writeLibrary(readLsLibrary())
}

export function schedulePersistLibraryChrome(): void {
  void persistLibraryChrome().catch(() => {})
}
