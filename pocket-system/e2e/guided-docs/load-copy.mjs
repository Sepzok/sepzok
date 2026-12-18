import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CATALOGS } from '../../src/lib/i18n/catalog.ts'

const pluginsDir = fileURLToPath(new URL('../../plugins/', import.meta.url))

/** Host catalog plus every plugin text bundle, so flows read node text too. */
async function loadAll() {
  const out = { 'zh-CN': { ...CATALOGS['zh-CN'] }, en: { ...CATALOGS.en } }
  for (const id of readdirSync(pluginsDir).sort()) {
    const file = join(pluginsDir, id, 'web/i18n/index.ts')
    if (!existsSync(file)) continue
    const { messages } = await import(file)
    for (const locale of Object.keys(out)) Object.assign(out[locale], messages[locale])
  }
  return out
}

const ALL = await loadAll()

/**
 * @param {'zh-CN' | 'en'} locale
 * @param {string} key
 */
export function hostCopy(locale, key) {
  const catalog = ALL[locale]
  if (!catalog) {
    throw new Error(`hostCopy: unknown locale ${locale}`)
  }
  const value = catalog[key]
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`hostCopy: missing i18n key ${key} in ${locale}`)
  }
  return value
}

export function assertKeyInBothLocales(key) {
  hostCopy('zh-CN', key)
  hostCopy('en', key)
}
