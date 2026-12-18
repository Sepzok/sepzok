import { HELP_DOC_ASSETS_BASE } from '../cloud/pocketPackHost.ts'
import { officialNetworkAllowed } from '../cloud/officialNetwork.ts'
import { isHelpArticleId, type HelpArticleId } from './catalog.ts'
import type { Locale } from '../i18n/types.ts'

export type IllustratedStep = {
  title: string
  description?: string
  image: string
}

export type IllustratedArticle = {
  articleId: HelpArticleId
  locale: Locale
  steps: IllustratedStep[]
}

const LOCAL_HELP_DOC_ASSETS_PREFIX = '/help/doc_assets'

/** Install-package SPA origins (Android WebViewAssetLoader / iOS custom scheme). */
export function usesHostedHelpDocAssets(
  hostname: string | undefined | null = globalThis.location?.hostname,
): boolean {
  if (!hostname) return false
  return (
    hostname === 'appassets.androidplatform.net' ||
    hostname.startsWith('appassets.')
  )
}

/** Map baked `/help/doc_assets/...` image paths to hosting when screenshots are stripped. */
export function resolveIllustratedImageUrl(
  image: string,
  hostname: string | undefined | null = globalThis.location?.hostname,
): string {
  const prefix = `${LOCAL_HELP_DOC_ASSETS_PREFIX}/`
  if (!image.startsWith(prefix)) return image
  if (!officialNetworkAllowed()) return image
  if (!usesHostedHelpDocAssets(hostname)) return image
  const base = HELP_DOC_ASSETS_BASE.trim().replace(/\/$/, '')
  if (!base) return image
  return `${base}/${image.slice(prefix.length)}`
}

export function illustratedJsonUrl(
  locale: Locale,
  articleId: HelpArticleId,
): string {
  // JSON stays in the install package (tiny); only screenshots are hosted.
  return `${LOCAL_HELP_DOC_ASSETS_PREFIX}/${locale}/${articleId}/illustrated.json`
}

export function resolveIllustratedArticle(
  articleId: HelpArticleId,
  locale: Locale,
  loaded: IllustratedArticle | null,
): IllustratedArticle | null {
  if (!loaded) return null
  if (loaded.articleId !== articleId) return null
  if (loaded.locale !== locale) return null
  if (!Array.isArray(loaded.steps) || loaded.steps.length === 0) return null
  return loaded
}

function asIllustratedArticle(
  raw: unknown,
  hostname: string | undefined | null,
): IllustratedArticle | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as Partial<IllustratedArticle>
  if (!isHelpArticleId(row.articleId)) return null
  if (row.locale !== 'zh-CN' && row.locale !== 'en') return null
  if (!Array.isArray(row.steps) || row.steps.length === 0) return null
  const steps: IllustratedStep[] = []
  for (const step of row.steps) {
    if (!step || typeof step !== 'object') return null
    if (typeof step.title !== 'string' || !step.title.trim()) return null
    if (typeof step.image !== 'string' || !step.image.trim()) return null
    steps.push({
      title: step.title,
      description:
        typeof step.description === 'string' ? step.description : undefined,
      image: resolveIllustratedImageUrl(step.image, hostname),
    })
  }
  return { articleId: row.articleId, locale: row.locale, steps }
}

export async function loadIllustratedHelp(
  articleId: HelpArticleId,
  locale: Locale,
  fetchImpl: typeof fetch = fetch,
  hostname: string | undefined | null = globalThis.location?.hostname,
): Promise<IllustratedArticle | null> {
  const url = illustratedJsonUrl(locale, articleId)
  try {
    const res = await fetchImpl(url)
    if (!res.ok) return null
    const parsed = asIllustratedArticle(await res.json(), hostname)
    return resolveIllustratedArticle(articleId, locale, parsed)
  } catch {
    return null
  }
}
