import { validateManifestUrl } from './manifest.ts'
import { t } from '../i18n/runtime.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
import { channelConfig } from '../capability/query.ts'

const STORAGE_KEY = 'sepzok.appUpdate.manifestUrl'
const SEEDED_KEY = 'sepzok.appUpdate.manifestUrlSeeded'

function officialUpdateHosts(): Set<string> {
  return new Set(channelConfig().updateHosts.map((h) => h.toLowerCase()))
}

/**
 * True when a normal (developer options closed) user sits on an official channel
 * but holds a manifest URL whose host is not an official update host. Such a URL
 * can only come from an earlier editable build; the official default replaces it.
 * Self-hosted channels (no official hosts) never match.
 */
export function shouldResetUnofficialSourceForUser(
  stored: string,
  defaultUrl: string,
  developerUnlocked: boolean,
): boolean {
  if (developerUnlocked) return false
  const hosts = officialUpdateHosts()
  if (hosts.size === 0) return false
  const storedV = validateManifestUrl(stored)
  const defaultV = validateManifestUrl(defaultUrl)
  if (storedV.ok === false || !storedV.url) return false
  if (defaultV.ok === false || !defaultV.url) return false
  try {
    const host = new URL(storedV.url).hostname.toLowerCase()
    return !hosts.has(host)
  } catch {
    return false
  }
}

function updateChannelFromPathname(pathname: string): string {
  const parts = pathname.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean)
  return (parts[0] || '').toLowerCase()
}

/**
 * True when `stored` is an official-host update URL that tip builds should
 * replace with the APK-baked default (retired channel or shut-down legacy host).
 * Not a check-time fallback: only known official retired / moved sources.
 */
export function shouldRewriteRetiredOfficialAppUpdateUrl(
  stored: string,
  defaultUrl: string,
): boolean {
  const storedV = validateManifestUrl(stored)
  const defaultV = validateManifestUrl(defaultUrl)
  if (storedV.ok === false || !storedV.url) return false
  if (defaultV.ok === false || !defaultV.url) return false
  if (storedV.url === defaultV.url) return false

  let storedUrl: URL
  let defaultParsed: URL
  try {
    storedUrl = new URL(storedV.url)
    defaultParsed = new URL(defaultV.url)
  } catch {
    return false
  }

  const host = storedUrl.hostname.toLowerCase()
  const config = channelConfig()
  if (!officialUpdateHosts().has(host)) return false

  const channel = updateChannelFromPathname(storedUrl.pathname)
  if (!channel) return false

  const tipChannel = updateChannelFromPathname(defaultParsed.pathname) || config.updateChannel
  const legacyHost = config.legacyUpdateHost
  if (legacyHost && host === legacyHost) {
    return true
  }
  if (channel === tipChannel) {
    return false
  }
  if (config.previewUpdatePrefix && tipChannel.startsWith(config.previewUpdatePrefix)) return true
  return config.retiredUpdateChannels.includes(channel)
}

export function loadAppUpdateManifestUrl(): string {
  try {
    if (typeof localStorage === 'undefined') return ''
    const raw = hostStorageGet(STORAGE_KEY)
    return typeof raw === 'string' ? raw : ''
  } catch {
    return ''
  }
}

export function saveAppUpdateManifestUrl(raw: string): string {
  const v = validateManifestUrl(raw)
  if (v.ok === false) {
    throw new Error(v.error)
  }
  if (typeof localStorage === 'undefined') {
    throw new Error(t('errors.appUpdate.localStorageSaveManifestUrl'))
  }
  if (!v.url) {
    hostStorageRemove(STORAGE_KEY)
    return ''
  }
  hostStorageSet(STORAGE_KEY, v.url)
  return v.url
}

/**
 * Seed from BuildConfig default when empty; rewrite known retired official
 * sources to the baked tip URL. Custom URLs are kept only when
 * `developerUnlocked` (developer options open) or on a self-hosted channel;
 * on an official channel a normal user's non-official URL is reset to default.
 */
export function seedAppUpdateManifestUrlOnce(
  defaultUrl: string,
  developerUnlocked: boolean,
): string {
  const current = loadAppUpdateManifestUrl()
  const resetUnofficial =
    !!current && shouldResetUnofficialSourceForUser(current, defaultUrl, developerUnlocked)
  if (
    current &&
    (resetUnofficial || shouldRewriteRetiredOfficialAppUpdateUrl(current, defaultUrl))
  ) {
    try {
      const rewritten = saveAppUpdateManifestUrl(defaultUrl)
      try {
        hostStorageSet(SEEDED_KEY, '1')
      } catch {
        /* ignore */
      }
      return rewritten
    } catch {
      return current
    }
  }
  if (current) return current
  try {
    if (typeof localStorage === 'undefined') return ''
    if (hostStorageGet(SEEDED_KEY) === '1') return ''
  } catch {
    return ''
  }
  const v = validateManifestUrl(defaultUrl)
  if (v.ok === false || !v.url) {
    try {
      hostStorageSet(SEEDED_KEY, '1')
    } catch {
      /* ignore */
    }
    return ''
  }
  try {
    hostStorageSet(STORAGE_KEY, v.url)
    hostStorageSet(SEEDED_KEY, '1')
  } catch {
    return ''
  }
  return v.url
}
