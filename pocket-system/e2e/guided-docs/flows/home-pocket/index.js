// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { clickBracket } = require('../_util.js')
const { gotoHost, tab, waitDock } = require('../host.js')

assertKeyInBothLocales('chrome.tab.home')
assertKeyInBothLocales('chrome.home.messageInput')

/**
 * @param {'zh-CN' | 'en'} locale
 */
function homePocketFlow(locale) {
  const entry = hostCopy(locale, 'chrome.home.messageInput')
  return {
    id: `home-pocket-${locale}`,
    flowId: 'home-dictate',
    title: locale === 'en' ? 'Dock message' : '底栏发消息',
    articleId: 'home-dictate',
    locale,
    auth: 'session',
    chapterTitles: { home: locale === 'en' ? 'Sepzok' : '随造' },
    stepMeta: [{ stepId: 'tap-pocket', title: entry, chapterId: 'home' }],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      return {}
    },
    steps: {
      'tap-pocket': clickBracket({
        beforeTitle: entry,
        clickTitle: entry,
        afterTitle: entry,
        getTarget: async (page) => {
          const composer = page.getByTestId('root-host-chat-composer')
          if (await composer.isVisible().catch(() => false)) return composer
          return tab(page, 'dictation')
        },
        getAfterTarget: (page) =>
          page
            .locator(
              '[data-guide-target="new-chat"], [data-guide-target="dock-dictation"]',
            )
            .filter({ visible: true })
            .first(),
        afterWait: async (page) => {
          await page
            .locator(
              '[data-guide-target="new-chat"], [data-guide-target="dock-dictation"]',
            )
            .filter({ visible: true })
            .first()
            .waitFor({ state: 'visible', timeout: 10_000 })
        },
      }),
    },
    async assert(page) {
      const chats = page
        .locator('[data-guide-target="new-chat"]')
        .filter({ visible: true })
      if ((await chats.count()) > 0) return
      await waitDock(page, locale)
    },
  }
}

module.exports = { homePocketFlow }
