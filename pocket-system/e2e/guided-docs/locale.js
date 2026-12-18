// @ts-check

/** @typedef {'zh-CN' | 'en'} PocketLocale */

const LOCALES = Object.freeze(['zh-CN', 'en'])

/**
 * @param {unknown} raw
 * @returns {PocketLocale}
 */
function parseLocale(raw) {
  if (raw == null || raw === '') return 'zh-CN'
  const locale = String(raw).trim()
  if (locale === 'zh-CN' || locale === 'en') return locale
  throw new Error(
    `POCKET_E2E_LOCALE must be zh-CN|en, got ${JSON.stringify(raw)}`,
  )
}

/**
 * @param {{ locale?: unknown }} [input]
 * @returns {PocketLocale}
 */
function resolveLocale(input = {}) {
  return parseLocale(
    Object.prototype.hasOwnProperty.call(input, 'locale')
      ? input.locale
      : process.env.POCKET_E2E_LOCALE,
  )
}

/** TND overlay: product `en` → `en-US`. */
function toGuidedLocale(locale) {
  const pocket = parseLocale(locale)
  return pocket === 'en' ? 'en-US' : 'zh-CN'
}

module.exports = {
  LOCALES,
  parseLocale,
  resolveLocale,
  toGuidedLocale,
}
