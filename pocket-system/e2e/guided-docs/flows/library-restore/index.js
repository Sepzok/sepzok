// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { clickBracket, frameOnly } = require('../_util.js')
const { gotoHost, tab, waitDock, waitManageSurface } = require('../host.js')

assertKeyInBothLocales('library.apps.showArchived')
assertKeyInBothLocales('library.apps.archivedTitle')
assertKeyInBothLocales('library.apps.action.restore')
assertKeyInBothLocales('library.apps.emptyArchive')
assertKeyInBothLocales('library.toolbar.new')
assertKeyInBothLocales('library.apps.done')

/**
 * @param {'zh-CN' | 'en'} locale
 */
function libraryRestoreFlow(locale) {
  const archivedTitle = hostCopy(locale, 'library.apps.archivedTitle')
  const restore = hostCopy(locale, 'library.apps.action.restore')
  const empty = hostCopy(locale, 'library.apps.emptyArchive')
  return {
    id: `library-restore-${locale}`,
    flowId: 'library-restore',
    title: locale === 'en' ? 'Library restore' : '应用库恢复',
    articleId: 'library-restore',
    locale,
    auth: 'session',
    chapterTitles: { library: hostCopy(locale, 'chrome.tab.library') },
    stepMeta: [
      { stepId: 'open-archive', title: archivedTitle, chapterId: 'library' },
      { stepId: 'restore-entry', title: restore, chapterId: 'library' },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await tab(page, 'library').click()
      await waitManageSurface(page, locale)
      return {}
    },
    steps: {
      'open-archive': clickBracket({
        beforeTitle: archivedTitle,
        clickTitle: archivedTitle,
        afterTitle: archivedTitle,
        prep: async (page) => {
          const newLabel = hostCopy(locale, 'library.toolbar.new')
          await page.getByLabel(newLabel, { exact: true }).filter({ visible: true }).click()
          await page.getByRole('menu').waitFor({ state: 'visible', timeout: 10_000 })
        },
        getTarget: (page) =>
          page.getByRole('menu').getByRole('menuitem').filter({ hasText: archivedTitle }),
        getAfterTarget: (page) =>
          page
            .getByText(empty)
            .or(page.getByText(archivedTitle))
            .or(page.getByText(restore))
            .filter({ visible: true }),
        afterWait: async (page) => {
          await page
            .getByText(archivedTitle)
            .or(page.getByText(empty))
            .or(page.getByText(restore))
            .filter({ visible: true })
            .first()
            .waitFor({ state: 'visible', timeout: 15_000 })
        },
      }),
      'restore-entry': frameOnly({
        title: restore,
        getTarget: (page) =>
          page.getByText(restore).or(page.getByText(empty)).first(),
      }),
    },
    async assert(page) {
      const hasRestore = (await page.getByText(restore).count()) > 0
      const hasEmpty = (await page.getByText(empty).count()) > 0
      const hasTitle = (await page.getByText(archivedTitle).count()) > 0
      if (!hasRestore && !hasEmpty && !hasTitle) {
        throw new Error('library-restore: expected archive chrome')
      }
    },
  }
}

module.exports = { libraryRestoreFlow }
