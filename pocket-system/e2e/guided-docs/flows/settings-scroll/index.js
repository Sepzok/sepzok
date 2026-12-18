// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, tab, waitDock } = require('../host.js')

const KEYS = [
  'chrome.tab.settings',
  'settings.nav.developerHub',
  'settings.page.developerHub',
  'settings.nav.hostPlugins',
  'chrome.common.back',
]
for (const key of KEYS) assertKeyInBothLocales(key)

/**
 * @param {import('playwright').Page} page
 */
async function settingsScrollerTop(page) {
  return page.evaluate(() => {
    const pageEl = document.querySelector(
      '.page.settings-page:not([inert])',
    )
    if (!(pageEl instanceof HTMLElement)) return 0
    const body = pageEl.querySelector('.settings-subpage-body')
    if (body instanceof HTMLElement) return body.scrollTop
    return pageEl.scrollTop
  })
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function settingsScrollFlow(locale) {
  const rowTitle = hostCopy(locale, 'settings.nav.developerHub')
  const pageTitle = hostCopy(locale, 'settings.page.developerHub')
  const childRow = hostCopy(locale, 'settings.nav.hostPlugins')
  const backLabel = hostCopy(locale, 'chrome.common.back')
  return {
    id: `settings-scroll-${locale}`,
    flowId: 'settings-scroll',
    title: locale === 'en' ? 'Settings back keeps place' : '设置返回记住位置',
    locale,
    auth: 'session',
    chapterTitles: { settings: hostCopy(locale, 'chrome.tab.settings') },
    stepMeta: [
      { stepId: 'root', title: hostCopy(locale, 'chrome.tab.settings'), chapterId: 'settings' },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await tab(page, 'settings').click()
      // Curated home fits a tall phone; a short frame still has to scroll
      // to the last group, which is the path this flow locks.
      await page.setViewportSize({ width: 390, height: 320 })
      return {}
    },
    steps: {
      root: defineActions([
        {
          actionId: 'open-nested',
          type: 'custom',
          title: rowTitle,
          run: async (page, session, state) => {
            const row = page
              .locator('.settings-nav-row')
              .filter({
                has: page.locator('.settings-section-title').getByText(rowTitle, {
                  exact: true,
                }),
              })
              .filter({ visible: true })
              .first()
            await row.waitFor({ state: 'visible', timeout: 15_000 })
            let before = 0
            for (const height of [420, 320, 240, 180]) {
              await page.setViewportSize({ width: 390, height })
              before = await row.evaluate((el) => {
                const pageEl = el.closest('.page.settings-page')
                if (!(pageEl instanceof HTMLElement)) return 0
                if (pageEl.scrollHeight <= pageEl.clientHeight + 8) return 0
                const top =
                  el.getBoundingClientRect().top -
                  pageEl.getBoundingClientRect().top +
                  pageEl.scrollTop
                pageEl.scrollTop = Math.max(8, top - 8)
                return pageEl.scrollTop
              })
              if (before >= 8) break
            }
            if (before < 8) {
              throw new Error(
                `settings-scroll: root list must scroll before opening a subpage, got ${before}`,
              )
            }
            state.beforeTop = before
            await row.evaluate((el) => {
              if (el instanceof HTMLElement) el.click()
            })
            await page
              .locator('.settings-nav-bar-title')
              .getByText(pageTitle, { exact: true })
              .waitFor({ state: 'visible' })
            await page
              .getByText(childRow, { exact: true })
              .filter({ visible: true })
              .first()
              .waitFor({ state: 'visible' })
            const nestedTop = await settingsScrollerTop(page)
            if (nestedTop !== 0) {
              throw new Error(
                `settings-scroll: new subpage must start at 0, got ${nestedTop}`,
              )
            }
          },
        },
        {
          actionId: 'back-restores',
          type: 'custom',
          title: backLabel,
          run: async (page, session, state) => {
            const back = page
              .locator('.settings-nav-bar .page-back')
              .filter({ visible: true })
              .first()
            await back.evaluate((el) => {
              if (el instanceof HTMLElement) el.click()
            })
            const row = page
              .locator('.settings-nav-row')
              .filter({
                has: page.locator('.settings-section-title').getByText(rowTitle, {
                  exact: true,
                }),
              })
              .filter({ visible: true })
              .first()
            await row.waitFor({ state: 'visible' })
            const expected = Number(state.beforeTop)
            await page.waitForFunction(
              (want) => {
                const pageEl = document.querySelector(
                  '.page.settings-page:not([inert])',
                )
                if (!(pageEl instanceof HTMLElement)) return false
                const body = pageEl.querySelector('.settings-subpage-body')
                const top =
                  body instanceof HTMLElement ? body.scrollTop : pageEl.scrollTop
                return Math.abs(top - Number(want)) <= 16
              },
              expected,
              { timeout: 3_000 },
            )
          },
        },
      ]),
    },
    async assert(page) {
      await page
        .locator('.page.settings-page.host-page')
        .filter({ visible: true })
        .first()
        .waitFor({ state: 'visible' })
    },
  }
}

module.exports = { settingsScrollFlow }
