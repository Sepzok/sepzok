// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { clickBracket, defineActions } = require('../_util.js')
const { gotoHost, tab, visibleHeading, waitDock } = require('../host.js')

assertKeyInBothLocales('library.shelf.builtinApps')
assertKeyInBothLocales('chrome.tab.discover')
assertKeyInBothLocales('chrome.empty.home.same')

/**
 * @param {'zh-CN' | 'en'} locale
 */
function discoverTryFlow(locale) {
  const discover = hostCopy(locale, 'chrome.tab.discover')
  const builtin = hostCopy(locale, 'library.shelf.builtinApps')
  const same = hostCopy(locale, 'chrome.empty.home.same')
  return {
    id: `discover-try-${locale}`,
    flowId: 'discover-try',
    title: locale === 'en' ? 'Discover try' : '发现页体验',
    articleId: 'discover-try',
    locale,
    auth: 'session',
    chapterTitles: { discover },
    stepMeta: [
      { stepId: 'open', title: discover, chapterId: 'discover' },
      { stepId: 'remix-card', title: same, chapterId: 'discover' },
      { stepId: 'try', title: builtin, chapterId: 'discover' },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      return {}
    },
    steps: {
      open: clickBracket({
        beforeTitle: discover,
        clickTitle: discover,
        afterTitle: discover,
        getTarget: (page) => tab(page, 'discover'),
        getAfterTarget: (page) => page.locator('.discover-page').first(),
        afterWait: async (page) => {
          await page.locator('.discover-page').first().waitFor({ state: 'visible', timeout: 25_000 })
          await page
            .locator('.discover-page .home-remix-card')
            .first()
            .waitFor({ state: 'visible', timeout: 25_000 })
        },
      }),
      // Pin one remix card mid-list so the frame differs from open__after (top chips).
      'remix-card': defineActions([
        {
          actionId: 'pin',
          type: 'move',
          title: same,
          captureStill: true,
          run: async (page, session) => {
            const cards = page.locator('.discover-page .home-remix-card')
            await cards.first().waitFor({ state: 'visible', timeout: 25_000 })
            const count = await cards.count()
            const card = cards.nth(Math.min(2, Math.max(0, count - 1)))
            await card.evaluate((el) => {
              el.scrollIntoView({ block: 'start', inline: 'nearest' })
            })
            // Pull top action chips off-screen so this still ≠ open overview.
            await page.evaluate(() => {
              const scroller =
                document.querySelector('.discover-page .discover-scroll') ||
                document.querySelector('.discover-page')
              if (scroller instanceof HTMLElement) {
                scroller.scrollTop = Math.max(scroller.scrollTop, 220)
              }
            })
            const sameBtn = card
              .getByRole('button', { name: same, exact: true })
              .or(card.getByText(same, { exact: true }))
              .first()
            await sameBtn.waitFor({ state: 'visible', timeout: 10_000 })
            return session.docClick(page, sameBtn, {
              label: same,
              style: 'emphasis',
              click: false,
            })
          },
        },
      ]),
      try: clickBracket({
        beforeTitle: builtin,
        clickTitle: builtin,
        afterTitle: builtin,
        getTarget: (page) => page.getByText(builtin).first(),
        afterWait: async (page) => {
          await visibleHeading(page, builtin).waitFor({ state: 'visible', timeout: 20_000 })
        },
      }),
    },
    async assert(page) {
      await visibleHeading(page, builtin).waitFor({ state: 'visible' })
    },
  }
}

module.exports = { discoverTryFlow }
