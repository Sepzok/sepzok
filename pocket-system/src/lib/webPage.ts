/** Snapshot returned by Sepzok cloud POST /v1/web-page. */

import { t } from './i18n/runtime.ts'

export type SharedPageSnapshot = {
  url: string
  finalUrl?: string
  title?: string
  description?: string
  text?: string
  truncated?: boolean
}

export type FetchSharedPage = (url: string) => Promise<SharedPageSnapshot>

export function formatSharedPageBlock(page: SharedPageSnapshot): string {
  const lines: string[] = []
  const title = page.title?.trim()
  const description = page.description?.trim()
  const text = page.text?.trim()
  if (title) lines.push(t('prompts.shareCompose.pageTitle', { title }))
  if (description && description !== title) {
    lines.push(t('prompts.shareCompose.pageDescription', { description }))
  }
  if (text) {
    lines.push(t('prompts.shareCompose.pageBody'), text)
    if (page.truncated) lines.push(t('prompts.shareCompose.pageTruncated'))
  }
  return lines.join('\n').trim()
}

export function pageTitleAsAppName(title: string | undefined, max = 40): string {
  const name = String(title || '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!name) return ''
  return name.slice(0, max)
}

export function formatPageFetchError(err: unknown): string {
  const name = err instanceof Error ? err.name : ''
  const message = err instanceof Error ? err.message.trim() : ''
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : ''
  if (name === 'CloudNotConfiguredError' || code === 'unauthorized') {
    return t('errors.webPage.needLogin')
  }
  switch (code) {
    case 'blocked_url':
      return t('errors.webPage.blocked')
    case 'not_html':
      return t('errors.webPage.notHtml')
    case 'timeout':
      return t('errors.webPage.timeout')
    case 'too_large':
      return t('errors.webPage.tooLarge')
    case 'missing_url':
    case 'invalid_url':
      return t('errors.webPage.invalidUrl')
    default:
      return message || t('errors.webPage.failed')
  }
}
