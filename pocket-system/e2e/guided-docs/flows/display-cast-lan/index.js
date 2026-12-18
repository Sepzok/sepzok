// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { clickBracket } = require('../_util.js')
const { gotoHost, openDisplayCast, waitDock } = require('../host.js')

assertKeyInBothLocales('library.apps.action.castDisplay')
assertKeyInBothLocales('display.cast.title')
assertKeyInBothLocales('display.cast.goOnline')
assertKeyInBothLocales('display.cast.lanLead')
assertKeyInBothLocales('display.cast.lanUnavailable')

/**
 * @param {'zh-CN' | 'en'} locale
 */
function displayCastLanFlow(locale) {
  const cast = hostCopy(locale, 'library.apps.action.castDisplay')
  const title = hostCopy(locale, 'display.cast.title')
  const lanLead = hostCopy(locale, 'display.cast.lanLead')
  const lanDown = hostCopy(locale, 'display.cast.lanUnavailable')
  const goOnline = hostCopy(locale, 'display.cast.goOnline')
  return {
    id: `display-cast-lan-${locale}`,
    flowId: 'display-cast-lan',
    title: locale === 'en' ? 'Display LAN chrome' : '投屏局域网入口',
    articleId: 'connect-cast',
    locale,
    auth: 'session',
    needs: 'nearby',
    chapterTitles: { cast: title },
    stepMeta: [{ stepId: 'cast-entry', title: cast, chapterId: 'cast' }],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      return {}
    },
    steps: {
      'cast-entry': clickBracket({
        beforeTitle: title,
        clickTitle: title,
        afterTitle: title,
        prep: async (page) => {
          await openDisplayCast(page)
          await page
            .getByText(title, { exact: true })
            .filter({ visible: true })
            .first()
            .waitFor({ state: 'visible', timeout: 15_000 })
        },
        getTarget: (page) =>
          page.getByText(title, { exact: true }).filter({ visible: true }),
        afterWait: async (page) => {
          await page
            .getByText(lanLead, { exact: true })
            .or(page.getByText(lanDown, { exact: true }))
            .or(page.getByText(goOnline, { exact: true }))
            .filter({ visible: true })
            .first()
            .waitFor({ state: 'visible', timeout: 20_000 })
        },
      }),
    },
    async assert(page) {
      const hasTitle =
        (await page.getByText(title, { exact: true }).filter({ visible: true }).count()) > 0
      const hasLan =
        (await page.getByText(lanLead, { exact: true }).filter({ visible: true }).count()) +
          (await page.getByText(lanDown, { exact: true }).filter({ visible: true }).count()) +
          (await page.getByText(goOnline, { exact: true }).filter({ visible: true }).count()) >
        0
      if (!hasTitle || !hasLan) {
        throw new Error('display-cast-lan: expected LAN cast chrome')
      }
    },
  }
}

module.exports = { displayCastLanFlow }
