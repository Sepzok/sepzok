import { changeLocale } from './i18n/changeLocale.ts'
import { writeStoredLocale } from './i18n/storage.ts'
import { installE2eAuthFromSearch } from './e2eAuth.ts'
import { parseE2eQuery } from './e2eQuery.ts'

export function isE2eDev(dev = import.meta.env.DEV): boolean {
  return dev === true
}

/**
 * DEV query only. Production builds ignore every pocket-e2e* param.
 */
export function applyE2eBootFromQuery(opts?: {
  search?: string
  dev?: boolean
}): { auth: ReturnType<typeof installE2eAuthFromSearch>; locale: 'zh-CN' | 'en' | null } {
  if (!isE2eDev(opts?.dev)) {
    return { auth: null, locale: null }
  }
  const search =
    opts?.search ??
    (typeof location !== 'undefined' ? location.search : '')
  const parsed = parseE2eQuery(search)
  if (!parsed.enabled) {
    return { auth: null, locale: null }
  }
  if (parsed.locale) {
    writeStoredLocale(parsed.locale)
    changeLocale(parsed.locale)
  }
  const auth = installE2eAuthFromSearch(search)
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.pocketE2e = '1'
    document.documentElement.dataset.pocketViteMode = String(
      import.meta.env.MODE || '',
    )
    if (auth) document.documentElement.dataset.pocketE2eAuth = auth
    if (parsed.locale) document.documentElement.dataset.pocketE2eLocale = parsed.locale
  }
  return { auth, locale: parsed.locale }
}
