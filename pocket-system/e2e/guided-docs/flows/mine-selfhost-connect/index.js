// @ts-check
const { assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, tab, waitDock } = require('../host.js')

assertKeyInBothLocales('settings.hub.accountCloud')
assertKeyInBothLocales('settings.page.online.connection')

/**
 * @param {import('playwright').Page} page
 */
function settingsSurface(page) {
  return page.locator('.page.settings-page').filter({ visible: true })
}

/**
 * The connect-text entry is retired. This flow opens settings and checks
 * the page does not offer sepzok-mine paste or add.
 * @param {'zh-CN' | 'en'} locale
 */
function mineSelfhostConnectFlow(locale) {
  const title = locale === 'en' ? 'Service connect retired' : '服务连接已停用'
  return {
    id: `mine-selfhost-connect-${locale}`,
    flowId: 'mine-selfhost-connect',
    title,
    articleId: 'home-scan',
    locale,
    auth: 'guest',
    chapterTitles: { connect: title },
    stepMeta: [{ stepId: 'open-connection', title, chapterId: 'connect' }],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'guest' })
      await waitDock(page, locale)
      await tab(page, 'settings').click()
      await settingsSurface(page).waitFor({ state: 'visible', timeout: 15_000 })
      return {}
    },
    steps: {
      'open-connection': defineActions([
        {
          actionId: 'no-mine-paste',
          type: 'custom',
          title,
          captureStill: true,
          run: async (page) => {
            const paste = page.getByTestId('online.mine.paste-connect')
            if ((await paste.count()) > 0) {
              throw new Error('mine-selfhost-connect: paste connect is still on settings')
            }
            const body = await settingsSurface(page).innerText()
            if (body.includes('sepzok-mine:v1')) {
              throw new Error('mine-selfhost-connect: settings still show a mine connect payload')
            }
          },
        },
      ]),
    },
  }
}

module.exports = { mineSelfhostConnectFlow }
