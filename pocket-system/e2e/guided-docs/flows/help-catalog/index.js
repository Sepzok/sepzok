// @ts-check
const {
  hostCopy,
  assertKeyInBothLocales,
  listHelpSections,
} = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, helpNavRow, helpPanel, tab, waitDock, waitHelpPanel } = require('../host.js')

assertKeyInBothLocales('settings.nav.help')
assertKeyInBothLocales('settings.hub.helpFeedback')

/**
 * @param {'zh-CN' | 'en'} locale
 */
function helpCatalogFlow(locale) {
  const help = hostCopy(locale, 'settings.nav.help')
  const helpHub = hostCopy(locale, 'settings.hub.helpFeedback')
  const sections = listHelpSections()
  return {
    id: `help-catalog-${locale}`,
    flowId: 'help-catalog',
    title: locale === 'en' ? 'Help catalog' : '使用说明目录',
    locale,
    auth: 'session',
    chapterTitles: { help },
    stepMeta: [{ stepId: 'walk-articles', title: help, chapterId: 'help' }],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await tab(page, 'settings').click()
      const hubRow = page
        .locator('.settings-nav-row')
        .filter({ hasText: helpHub })
        .filter({ visible: true })
        .first()
      await hubRow.scrollIntoViewIfNeeded()
      await hubRow.click()
      await page
        .locator('.settings-nav-row')
        .filter({ hasText: help })
        .filter({ visible: true })
        .first()
        .click()
      await waitHelpPanel(page)
      return { opened: 0 }
    },
    steps: {
      'walk-articles': defineActions([
        {
          actionId: 'index',
          type: 'move',
          title: help,
          captureStill: true,
          run: async (page, session) => {
            const first = helpNavRow(
              page,
              hostCopy(locale, `help.section.${sections[0].id}.title`),
            )
            await first.waitFor({ state: 'visible', timeout: 15_000 })
            return session.docClick(page, first, { click: false, label: help })
          },
        },
        {
          actionId: 'walk',
          type: 'custom',
          title: locale === 'en' ? 'Open every article' : '打开每一篇',
          run: async (page, _session, state) => {
            const back = () => helpPanel(page).locator('.help-docs-head .page-back').first()
            for (const section of sections) {
              const sectionTitle = hostCopy(
                locale,
                `help.section.${section.id}.title`,
              )
              await waitHelpPanel(page)
              await helpNavRow(page, sectionTitle).click()
              await waitHelpPanel(page)
              await helpPanel(page)
                .locator('.help-docs-title')
                .getByText(sectionTitle, { exact: true })
                .waitFor({ state: 'visible', timeout: 10_000 })
              for (const articleId of section.articles) {
                const title = hostCopy(locale, `help.article.${articleId}.title`)
                const preview = hostCopy(locale, `help.article.${articleId}.preview`)
                await helpNavRow(page, title).click()
                await waitHelpPanel(page)
                await helpPanel(page)
                  .locator('.help-docs-title')
                  .getByText(title, { exact: true })
                  .waitFor({ state: 'visible', timeout: 10_000 })
                const hasPreview =
                  (await helpPanel(page).getByText(preview).count()) > 0
                const hasBody =
                  (await helpPanel(page)
                    .locator('.help-article p, .help-illustrated-step')
                    .count()) > 0
                if (!hasPreview && !hasBody) {
                  throw new Error(`help-catalog: ${articleId} has no body or preview`)
                }
                state.opened += 1
                await back().click()
                await helpNavRow(page, title).waitFor({
                  state: 'visible',
                  timeout: 10_000,
                })
              }
              await back().click()
              await helpNavRow(page, sectionTitle).waitFor({
                state: 'visible',
                timeout: 10_000,
              })
            }
          },
        },
        {
          actionId: 'after',
          type: 'move',
          title: help,
          captureStill: true,
          run: async (page, session) => {
            const first = helpNavRow(
              page,
              hostCopy(locale, `help.section.${sections[0].id}.title`),
            )
            return session.docClick(page, first, { click: false, label: help })
          },
        },
      ]),
    },
    async assert(_page, _ctx, state) {
      const expected = sections.reduce((n, s) => n + s.articles.length, 0)
      if (state.opened !== expected) {
        throw new Error(
          `help-catalog: opened ${state.opened} articles, expected ${expected}`,
        )
      }
    },
  }
}

module.exports = { helpCatalogFlow }
