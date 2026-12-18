// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { clickBracket, defineActions, frameOnly } = require('../_util.js')
const { dismissLegalReconsent, gotoHost, tab, waitDock, waitManageSurface } = require('../host.js')

assertKeyInBothLocales('library.apps.done')
assertKeyInBothLocales('library.toolbar.new')
assertKeyInBothLocales('library.toolbar.permissions')
assertKeyInBothLocales('library.apps.action.permissions')
assertKeyInBothLocales('library.apps.action.rename')
assertKeyInBothLocales('library.apps.action.setIcon')
assertKeyInBothLocales('library.apps.group.look')
assertKeyInBothLocales('library.apps.group.share')
assertKeyInBothLocales('library.apps.group.feedback')
assertKeyInBothLocales('library.apps.submenu.back')
assertKeyInBothLocales('library.iconPicker.title')
assertKeyInBothLocales('library.toolbar.inspectCode')
assertKeyInBothLocales('library.apps.group.organize')
assertKeyInBothLocales('library.apps.group.inspect')
assertKeyInBothLocales('chrome.tab.library')
assertKeyInBothLocales('library.apps.emptyTitle')
assertKeyInBothLocales('library.apps.emptyGoBuiltin')

/**
 * @param {'zh-CN' | 'en'} locale
 */
function libraryShelvesFlow(locale) {
  const library = hostCopy(locale, 'chrome.tab.library')
  const done = hostCopy(locale, 'library.apps.done')
  const plus = hostCopy(locale, 'library.toolbar.new')
  return {
    id: `library-shelves-${locale}`,
    flowId: 'library-shelves',
    title: locale === 'en' ? 'Library manage grid' : '应用库编辑宫格',
    articleId: 'library-shelves',
    locale,
    auth: 'session',
    chapterTitles: { library: library },
    stepMeta: [
      { stepId: 'open', title: library, chapterId: 'library' },
      { stepId: 'shelves', title: done, chapterId: 'library' },
      { stepId: 'menu', title: plus, chapterId: 'library' },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      return {}
    },
    steps: {
      open: clickBracket({
        beforeTitle: library,
        clickTitle: library,
        afterTitle: done,
        getTarget: (page) => tab(page, 'library'),
        getAfterTarget: (page) =>
          page.getByTestId('library-apps-done').filter({ visible: true }).first(),
        afterWait: async (page) => {
          await waitManageSurface(page, locale)
        },
      }),
      shelves: frameOnly({
        title: plus,
        getTarget: (page) =>
          page
            .locator('.apps-icon-grid, .apps-icon-cell, .empty-pocket')
            .or(page.getByText(hostCopy(locale, 'library.apps.emptyTitle'), { exact: true }))
            .or(page.getByText(hostCopy(locale, 'library.apps.emptyGoBuiltin'), { exact: true }))
            .filter({ visible: true })
            .first(),
      }),
      menu: defineActions([
        {
          actionId: 'toolbar',
          type: 'move',
          title: plus,
          captureStill: true,
          run: async (page, session) => {
            await dismissLegalReconsent(page, locale)
            const plusLabel = hostCopy(locale, 'library.toolbar.new')
            await page.getByLabel(plusLabel, { exact: true }).filter({ visible: true }).click()
            const panel = page.locator('.action-menu-panel').filter({ visible: true }).first()
            await panel.waitFor({ state: 'visible', timeout: 8_000 })
            for (const key of [
              'library.apps.group.organize',
              'library.apps.group.inspect',
              'library.toolbar.permissions',
            ]) {
              await panel
                .getByText(hostCopy(locale, key), { exact: true })
                .filter({ visible: true })
                .first()
                .waitFor({ state: 'visible', timeout: 8_000 })
            }
            return session.docClick(page, panel, {
              click: false,
              label: '管理页菜单',
            })
          },
        },
        {
          actionId: 'dismiss',
          type: 'custom',
          title: locale === 'en' ? 'Close menu' : '关闭菜单',
          run: async (page) => {
            await page.keyboard.press('Escape')
          },
        },
      ]),
    },
    async assert(page) {
      await waitManageSurface(page, locale)
      const moreDots = await page.locator('.apps-icon-more').filter({ visible: true }).count()
      const emptyGo = await page
        .getByText(hostCopy(locale, 'library.apps.emptyGoBuiltin'), { exact: true })
        .filter({ visible: true })
        .count()
      const emptyTitle = await page
        .getByText(hostCopy(locale, 'library.apps.emptyTitle'), { exact: true })
        .filter({ visible: true })
        .count()
      const grid = await page.locator('.apps-icon-grid, .apps-icon-cell').filter({ visible: true }).count()
      if (moreDots + emptyGo + emptyTitle + grid < 1) {
        throw new Error('library-shelves: expected manage grid, more-dots, or empty chrome')
      }
      const pager = page
        .locator('.library-store:not([inert]) .apps-screen-pager')
        .filter({ visible: true })
        .first()
      if (await pager.count()) {
        const box = await pager.boundingBox()
        const twoRows = 188
        if (!box || box.height <= twoRows) {
          throw new Error(
            `library-shelves: manage pager must fill leftover height, got ${box?.height ?? 'no box'}`,
          )
        }
      }
      // Pager pages stay mounted; click the first icon that is on screen.
      const clicked = await page.evaluate(() => {
        const hits = [
          ...document.querySelectorAll(
            '.library-store:not([inert]) .apps-icon-cell .apps-icon-hit',
          ),
        ]
        const vw = window.innerWidth
        const vh = window.innerHeight
        const el = hits.find((node) => {
          const r = node.getBoundingClientRect()
          return (
            r.width > 8 &&
            r.height > 8 &&
            r.left >= 0 &&
            r.top >= 0 &&
            r.right <= vw &&
            r.bottom <= vh
          )
        })
        if (!(el instanceof HTMLElement)) return false
        el.click()
        return true
      })
      if (clicked) {
        const sheet = page.locator('.action-sheet')
        await sheet.waitFor({ state: 'visible', timeout: 8_000 })
        for (const key of [
          'library.apps.group.look',
          'library.apps.action.rename',
          'library.apps.action.setIcon',
          'library.apps.group.organize',
          'library.apps.group.share',
          'library.apps.group.feedback',
          'library.apps.group.inspect',
        ]) {
          const label = hostCopy(locale, key)
          await sheet
            .getByText(label, { exact: true })
            .filter({ visible: true })
            .first()
            .waitFor({ state: 'visible', timeout: 8_000 })
        }
        for (const key of [
          'library.apps.action.permissions',
          'library.apps.action.exportFile',
          'library.apps.action.officialRepair',
          'library.apps.action.setCategory',
        ]) {
          const label = hostCopy(locale, key)
          if (
            await sheet
              .getByText(label, { exact: true })
              .filter({ visible: true })
              .count()
          ) {
            throw new Error(`library-shelves: ${key} must stay in a submenu`)
          }
        }
        await page.keyboard.press('Escape')
      }
    },
  }
}

module.exports = { libraryShelvesFlow }
