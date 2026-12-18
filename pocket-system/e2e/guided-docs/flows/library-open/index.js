// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { clickBracket } = require('../_util.js')
const { gotoHost, tab, visibleHeading, waitDock } = require('../host.js')

assertKeyInBothLocales('library.apps.open')
assertKeyInBothLocales('library.shelf.builtinApps')
assertKeyInBothLocales('library.apps.emptyGoBuiltin')
assertKeyInBothLocales('library.official.button.try')
assertKeyInBothLocales('library.apps.done')
assertKeyInBothLocales('library.toolbar.new')

/**
 * @param {'zh-CN' | 'en'} locale
 */
function libraryOpenFlow(locale) {
  const open = hostCopy(locale, 'library.apps.open')
  const builtin = hostCopy(locale, 'library.shelf.builtinApps')
  return {
    id: `library-open-${locale}`,
    flowId: 'library-open',
    title: locale === 'en' ? 'Open a builtin app' : '打开内置应用',
    articleId: 'library-open',
    locale,
    auth: 'session',
    chapterTitles: { library: hostCopy(locale, 'chrome.tab.library') },
    stepMeta: [{ stepId: 'open-builtin', title: open, chapterId: 'library' }],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await tab(page, 'discover').click()
      await page
        .locator('.discover-pin-btn')
        .filter({ hasText: builtin })
        .first()
        .click()
      await visibleHeading(page, builtin).waitFor({ state: 'visible', timeout: 20_000 })
      return {}
    },
    steps: {
      'open-builtin': clickBracket({
        beforeTitle: open,
        clickTitle: open,
        afterTitle: open,
        prep: async (page) => {
          const go = page
            .getByText(hostCopy(locale, 'library.apps.emptyGoBuiltin'), { exact: true })
            .filter({ visible: true })
          if (await go.count()) {
            await go.first().click()
            await visibleHeading(page, builtin).waitFor({ state: 'visible', timeout: 20_000 })
          }
        },
        getTarget: (page) =>
          page
            .getByRole('button', { name: hostCopy(locale, 'library.official.button.try') })
            .or(page.getByRole('button', { name: open }))
            .filter({ visible: true }),
        afterWait: async (page) => {
          await page
            .locator('iframe, .run-page, .store-official, .official-app-detail')
            .filter({ visible: true })
            .first()
            .waitFor({ state: 'visible', timeout: 30_000 })
        },
      }),
    },
    async assert(page) {
      const frames = await page.locator('iframe').filter({ visible: true }).count()
      const run = await page
        .locator('.run-page, [data-apps-screen-frame], .store-official, .official-app-detail')
        .filter({ visible: true })
        .count()
      const tryVisible = await page
        .getByRole('button', { name: hostCopy(locale, 'library.official.button.try') })
        .filter({ visible: true })
        .count()
      if (frames + run + tryVisible < 1) {
        throw new Error('library-open: expected an opened app or builtin try surface')
      }
    },
  }
}

module.exports = { libraryOpenFlow }
