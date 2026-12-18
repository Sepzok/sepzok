/**
 * Fixed link contract for packaged light apps (catalog / open shortcuts).
 *
 * - Package URL:  {origin}/packages/{slug}.sepzok.json（静态资源；非用户安装入口）
 * - Open link:    {origin}/?open={appId}
 * - Catalog:      {origin}/packages/catalog.json
 *
 * User install via /?import= is removed. Use file / share package bytes /
 * nearby LAN transfer, or official catalog download.
 * Slugs are stable identifiers; do not rename without a redirect/compat note.
 */

import { t } from './i18n/runtime.ts'

export interface CatalogPackage {
  slug: string
  /** Localized at read time via getter. */
  readonly name: string
  /** Localized at read time via getter. */
  readonly description: string
  /** Absolute path on the Sepzok origin, e.g. /packages/foo.sepzok.json */
  path: string
}

const PACKAGE_MSG: Record<string, { name: string; description: string }> = {
  'home-v1': {
    name: 'library.package.homeV1.name',
    description: 'library.package.homeV1.description',
  },
  'home-v2': {
    name: 'library.package.homeV2.name',
    description: 'library.package.homeV2.description',
  },
  'home-v3': {
    name: 'library.package.homeV3.name',
    description: 'library.package.homeV3.description',
  },
  'home-v4': {
    name: 'library.package.homeV4.name',
    description: 'library.package.homeV4.description',
  },
  'home-v5': {
    name: 'library.package.homeV5.name',
    description: 'library.package.homeV5.description',
  },
  'home-v6': {
    name: 'library.package.homeV6.name',
    description: 'library.package.homeV6.description',
  },
  'reference-skin': {
    name: 'library.package.referenceSkin.name',
    description: 'library.package.referenceSkin.description',
  },
}

function catalogEntry(
  slug: string,
  path: string,
): CatalogPackage {
  const keys = PACKAGE_MSG[slug]
  return {
    slug,
    path,
    get name() {
      return keys ? t(keys.name) : slug
    },
    get description() {
      return keys ? t(keys.description) : ''
    },
  }
}

/** APK-embedded packages (homes + optional skin). Cloud apps download at runtime. */
export const BUILTIN_PACKAGES: readonly CatalogPackage[] = [
  catalogEntry('home-v1', '/packages/home-v1.sepzok.json'),
  catalogEntry('home-v2', '/packages/home-v2.sepzok.json'),
  catalogEntry('home-v3', '/packages/home-v3.sepzok.json'),
  catalogEntry('home-v4', '/packages/home-v4.sepzok.json'),
  catalogEntry('home-v5', '/packages/home-v5.sepzok.json'),
  catalogEntry('home-v6', '/packages/home-v6.sepzok.json'),
  catalogEntry(
    'reference-skin',
    '/packages/reference-skin.sepzok-skin.json',
  ),
]

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function getOrigin(origin?: string): string {
  if (origin) return origin.replace(/\/$/, '')
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/$/, '')
  }
  throw new Error(t('library.package.error.origin'))
}

export function isSlug(value: string): boolean {
  return SLUG_RE.test(value)
}

/** Fixed path for any slug: /packages/{slug}.sepzok.json (or catalog path override). */
export function packagePathForSlug(slug: string): string {
  if (!isSlug(slug)) {
    throw new Error(t('library.package.error.invalidSlug', { slug }))
  }
  const hit = BUILTIN_PACKAGES.find((p) => p.slug === slug)
  if (hit) return hit.path
  return `/packages/${slug}.sepzok.json`
}

/** Direct download URL for a catalog package (or any absolute package path). */
export function buildPackageUrl(slugOrPath: string, origin?: string): string {
  const base = getOrigin(origin)
  if (slugOrPath.startsWith('/')) return `${base}${slugOrPath}`
  if (/^https?:\/\//i.test(slugOrPath)) return slugOrPath
  return `${base}${packagePathForSlug(slugOrPath)}`
}

/**
 * @deprecated User-channel /?import= install is removed. Kept for tests/docs legacy.
 */
export function buildImportLink(slugOrUrl: string, origin?: string): string {
  const base = getOrigin(origin)
  return `${base}/?import=${encodeURIComponent(slugOrUrl)}`
}

/** Open Sepzok directly into an installed light-app (for shortcuts / deep links). */
export function buildOpenLink(appId: string, origin?: string): string {
  const id = appId.trim()
  if (!id) {
    throw new Error(t('library.package.error.missingOpenAppId'))
  }
  const base = getOrigin(origin)
  return `${base}/?open=${encodeURIComponent(id)}`
}

export function readDisplayQuery(
  search: string = typeof window !== 'undefined' ? window.location.search : '',
): string | null {
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`)
  const value = params.get('display')
  return value?.trim() ? value.trim() : null
}

export function clearDisplayQuery(): void {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  if (!url.searchParams.has('display')) return
  url.searchParams.delete('display')
  const next = `${url.pathname}${url.search}${url.hash}`
  window.history.replaceState({}, '', next)
}

export function readOpenQuery(
  search: string = typeof window !== 'undefined' ? window.location.search : '',
): string | null {
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`)
  const value = params.get('open')
  return value?.trim() ? value.trim() : null
}

export function clearOpenQuery(): void {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  if (!url.searchParams.has('open')) return
  url.searchParams.delete('open')
  const next = `${url.pathname}${url.search}${url.hash}`
  window.history.replaceState({}, '', next)
}

/**
 * @deprecated Link install removed; retained for resolving static package paths in tooling.
 */
export function resolveImportSource(raw: string, origin?: string): string {
  const value = raw.trim()
  if (!value) {
    throw new Error(t('library.package.error.emptyImport'))
  }
  if (/^https?:\/\//i.test(value)) {
    return value
  }
  if (value.startsWith('/')) {
    return `${getOrigin(origin)}${value}`
  }
  if (isSlug(value)) {
    return buildPackageUrl(value, origin)
  }
  throw new Error(t('library.package.error.resolvePath'))
}

export function readImportQuery(
  search: string = typeof window !== 'undefined' ? window.location.search : '',
): string | null {
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`)
  const value = params.get('import')
  return value?.trim() ? value.trim() : null
}

export function clearImportQuery(): void {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  if (!url.searchParams.has('import')) return
  url.searchParams.delete('import')
  const next = `${url.pathname}${url.search}${url.hash}`
  window.history.replaceState({}, '', next)
}
