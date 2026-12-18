/**
 * Wave3: settings harness groups are 项目 / 轻应用.
 * commercial-cn web-cn hides developer hub (packApk off); inject a full
 * shipping profile so 创作方式 is reachable on the product path.
 */
const { defineActions } = require('../_util.js')
const { hostCopy } = require('../../hostCopy.js')
const { gotoHost, tab, waitDock } = require('../host.js')

/**
 * @param {import('playwright').Page} page
 */
async function enableGeekLocalTools(page) {
  await page.addInitScript(() => {
    window.__sepzokShipping = 'android-cn-sideload'
    window.__sepzokDistribution = 'geek'
  })
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function openDeveloperHub(page, locale) {
  const developerNav = hostCopy(locale, 'settings.nav.developerHub')
  const developerPage = hostCopy(locale, 'settings.page.developerHub')
  const row = page
    .locator('.settings-nav-row')
    .filter({
      has: page.locator('.settings-section-title').getByText(developerNav, {
        exact: true,
      }),
    })
    .filter({ visible: true })
    .first()
  await row.scrollIntoViewIfNeeded()
  await row.click()
  await page
    .locator('.settings-nav-bar-title')
    .getByText(developerPage, { exact: true })
    .waitFor({ state: 'visible', timeout: 15_000 })
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function studioHarnessGroupsFlow(locale) {
  const harnessPage = hostCopy(locale, 'settings.page.studioHarness')
  const groupProject = hostCopy(locale, 'settings.studioHarness.group.project')
  const groupLightApp = hostCopy(locale, 'settings.studioHarness.group.lightApp')
  const packCoding = hostCopy(locale, 'settings.studioHarness.pack.coding')

  return {
    id: `studio-harness-groups-${locale}`,
    flowId: 'studio-harness-groups',
    title: locale === 'en' ? 'Harness groups' : '创作方式分组',
    articleId: 'studio-harness-groups',
    locale,
    auth: 'session',
    chapterTitles: {
      settings: locale === 'en' ? 'Settings' : '设置',
    },
    stepMeta: [
      { stepId: 'harness-groups', title: harnessPage, chapterId: 'settings' },
    ],
    async prepareState(page, _session, ctx) {
      await enableGeekLocalTools(page)
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      return {}
    },
    steps: {
      'harness-groups': defineActions([
        {
          actionId: 'open',
          type: 'custom',
          title: harnessPage,
          captureStill: true,
          run: async (page, session) => {
            await tab(page, 'settings').click()
            await openDeveloperHub(page, locale)
            const harnessNav = hostCopy(locale, 'settings.nav.studioHarness')
            await page
              .locator('.settings-nav-row')
              .filter({
                has: page
                  .locator('.settings-section-title')
                  .getByText(harnessNav, { exact: true }),
              })
              .filter({ visible: true })
              .first()
              .click()
            const heading = page
              .locator('.settings-nav-bar-title')
              .getByText(harnessPage, { exact: true })
            await heading.waitFor({ state: 'visible', timeout: 15_000 })
            for (const label of [groupProject, groupLightApp, packCoding]) {
              await page
                .getByText(label, { exact: true })
                .filter({ visible: true })
                .first()
                .waitFor({ state: 'visible', timeout: 15_000 })
            }
            const body = await page
              .locator('.harness-settings, .settings-stack, .settings-page')
              .filter({ visible: true })
              .first()
              .innerText()
            for (const bad of ['日常', '专用']) {
              if (body.includes(bad)) {
                throw new Error(`forbidden harness group label: ${bad}`)
              }
            }
            return session.docClick(page, heading, {
              click: false,
              label: 'harness-groups',
            })
          },
        },
      ]),
    },
  }
}

module.exports = { studioHarnessGroupsFlow }
