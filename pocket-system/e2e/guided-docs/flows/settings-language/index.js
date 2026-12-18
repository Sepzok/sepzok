// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, tab, waitDock } = require('../host.js')

const KEYS = [
  'chrome.language.title',
  'chrome.language.zhCN',
  'chrome.language.en',
]
for (const key of KEYS) assertKeyInBothLocales(key)

/**
 * Wrong-language rescue: dock gear → first settings row (globe icon, same title in
 * both languages) → pick the other language. The e2e locale query pins the page
 * language, so the switch is asserted on the stored choice, not on re-rendered copy.
 * @param {'zh-CN' | 'en'} locale
 */
function settingsLanguageFlow(locale) {
  const title = hostCopy(locale, 'chrome.language.title')
  const zh = hostCopy(locale, 'chrome.language.zhCN')
  const en = hostCopy(locale, 'chrome.language.en')
  const other = locale === 'en' ? zh : en
  const otherId = locale === 'en' ? 'zh-CN' : 'en'
  return {
    id: `settings-language-${locale}`,
    flowId: 'settings-language',
    title: locale === 'en' ? 'Switch language' : '切换语言',
    locale,
    auth: 'session',
    chapterTitles: { language: title },
    stepMeta: [{ stepId: 'switch', title, chapterId: 'language' }],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await tab(page, 'settings').click()
      await page.locator('.settings-page').filter({ visible: true }).first().waitFor({
        state: 'visible',
        timeout: 15_000,
      })
      return {}
    },
    steps: {
      switch: defineActions([
        {
          actionId: 'rootRow',
          type: 'custom',
          title,
          captureStill: true,
          run: async (page, session) => {
            const rows = page.locator('.settings-page .settings-nav-row').filter({ visible: true })
            const first = rows.first()
            const firstText = (await first.innerText()).trim()
            if (!firstText.startsWith(title)) {
              throw new Error(
                `settings-language: first root row must be ${JSON.stringify(title)}, got ${JSON.stringify(firstText)}`,
              )
            }
            if ((await first.locator('.settings-root-icon svg').count()) !== 1) {
              throw new Error('settings-language: language row needs its leading icon')
            }
            const total = await rows.count()
            const withIcon = await rows.locator('.settings-root-icon').count()
            if (withIcon !== total) {
              throw new Error(`settings-language: ${withIcon}/${total} root rows have an icon`)
            }
            return session.docClick(page, first, { click: true, label: 'language-row' })
          },
        },
        {
          actionId: 'pick',
          type: 'custom',
          title: other,
          captureStill: true,
          run: async (page, session) => {
            await page
              .locator('.settings-nav-bar-title')
              .getByText(title, { exact: true })
              .waitFor({ state: 'visible', timeout: 15_000 })
            const options = page.locator('.settings-choice-row').filter({ visible: true })
            if ((await options.count()) !== 2) {
              throw new Error('settings-language: expected exactly two language options')
            }
            const target = options.filter({ hasText: other }).first()
            await session.docClick(page, target, { click: true, label: 'language-pick' })
            await page.waitForFunction(
              (id) => window.localStorage.getItem('sepzok.locale.v1') === id,
              otherId,
              { timeout: 8_000 },
            )
            return undefined
          },
        },
      ]),
    },
    async assert(page) {
      await page.locator('.settings-page').filter({ visible: true }).first().waitFor({
        state: 'visible',
      })
    },
  }
}

module.exports = { settingsLanguageFlow }
