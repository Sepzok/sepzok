// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, waitDock } = require('../host.js')

assertKeyInBothLocales('chrome.home.info.parkedWaiting')

const FIRST = 'Daily Journal'
const SECOND = 'Weekly Plan'

/**
 * @param {import('playwright').Page} page
 */
function parkedList(page) {
  return page.locator(
    '.shell-pager-pane:not([aria-hidden="true"]) .host-home-info-parked-list',
  )
}

/**
 * @param {import('playwright').Page} page
 */
async function backHome(page) {
  await page.evaluate(() => {
    const probe = window.__sepzokHostProbe
    if (probe && typeof probe.goHome === 'function') probe.goHome()
    else if (typeof window.__sepzokGoHome === 'function') window.__sepzokGoHome()
  })
}

/**
 * Two parked create sessions show on the home info bar.
 * Tap one to return; the other stays listed.
 *
 * @param {'zh-CN' | 'en'} locale
 */
function parkedOverlayContinuesFlow(locale) {
  const waiting = hostCopy(locale, 'chrome.home.info.parkedWaiting')
  const openTitle = locale === 'en' ? 'Open the first' : '打开第一路'
  return {
    id: `parked-overlay-continues-${locale}`,
    flowId: 'parked-overlay-continues',
    title: locale === 'en' ? 'Stacked continue cards' : '两路继续确认',
    articleId: 'home-inuse',
    locale,
    auth: 'guest',
    chapterTitles: { overlay: locale === 'en' ? 'Overlay' : '挂起' },
    stepMeta: [
      { stepId: 'open-first', title: openTitle, chapterId: 'overlay' },
      { stepId: 'other-stays', title: SECOND, chapterId: 'overlay' },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, {
        locale,
        auth: 'guest',
        extra: { 'pocket-parked-overlay': 'continues' },
      })
      await waitDock(page, locale)
      const list = parkedList(page)
      await list.waitFor({ state: 'visible', timeout: 15_000 })
      await list.getByText(FIRST, { exact: true }).waitFor({ state: 'visible' })
      await list.getByText(SECOND, { exact: true }).waitFor({ state: 'visible' })
      await list.getByText(waiting, { exact: true }).first().waitFor({
        state: 'visible',
      })
      return {}
    },
    steps: {
      'open-first': defineActions([
        {
          actionId: 'open',
          type: 'custom',
          title: openTitle,
          captureStill: true,
          run: async (page) => {
            await parkedList(page)
              .locator('.host-home-info-parked-item', { hasText: FIRST })
              .click()
            await page
              .locator('.studio-session-host[data-park-mode="foreground"]')
              .waitFor({ state: 'visible', timeout: 15_000 })
          },
        },
      ]),
      'other-stays': defineActions([
        {
          actionId: 'home',
          type: 'custom',
          title: SECOND,
          captureStill: true,
          run: async (page) => {
            await backHome(page)
            await waitDock(page, locale)
            const list = parkedList(page)
            await list.waitFor({ state: 'visible', timeout: 15_000 })
            await list.getByText(SECOND, { exact: true }).waitFor({
              state: 'visible',
            })
          },
        },
      ]),
    },
    async assert(page) {
      await waitDock(page, locale)
      await parkedList(page).getByText(SECOND, { exact: true }).waitFor({
        state: 'visible',
      })
    },
  }
}

module.exports = { parkedOverlayContinuesFlow }
