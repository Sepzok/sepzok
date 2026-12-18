// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, waitDock } = require('../host.js')
const { openMakeStep } = require('../createTabs.js')

const FLOW_KEYS = [
  'studio.createIm.historyPage',
  'studio.history.plans',
  'studio.createPlan.editionNth',
  'studio.createPlan.versionCurrent',
  'chrome.common.close',
]
for (const key of FLOW_KEYS) assertKeyInBothLocales(key)

/**
 * @param {import('playwright').Page} page
 */
function foregroundRoot(page) {
  return page
    .locator('.studio-session-host[data-park-mode="foreground"]')
    .or(page.locator('.studio-create-sheet').filter({ visible: true }))
    .first()
}

/**
 * Create-plan version history: open the history face and read edition 1.
 *
 * Seeds a light app with plans/1.md + plans/2.md via hostProbe, opens Studio
 * edit, then goes make tab -> history and opens an earlier edition read only.
 *
 * @param {'zh-CN' | 'en'} locale
 */
function planHistoryFlow(locale) {
  const history = hostCopy(locale, 'studio.createIm.historyPage')
  const editionTpl = hostCopy(locale, 'studio.createPlan.editionNth')
  const edition1 = editionTpl.replace(/\{n\}/g, '1')
  const close = hostCopy(locale, 'chrome.common.close')
  // Seeded plans always use zh step labels; chrome follows locale.
  const pastStep = '加一笔'
  return {
    id: `plan-history-${locale}`,
    flowId: 'plan-history',
    title: locale === 'en' ? 'Plan version history' : '任务计划历史版本',
    articleId: 'make-plan-history',
    locale,
    auth: 'session',
    chapterTitles: { history },
    stepMeta: [
      { stepId: 'open-history', title: history, chapterId: 'history' },
      { stepId: 'open-edition', title: edition1, chapterId: 'history' },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await page.waitForFunction(
        () =>
          typeof window.__sepzokHostProbe?.seedPlanArchiveApp === 'function' &&
          typeof window.__sepzokHostProbe?.openStudioEdit === 'function',
        null,
        { timeout: 30_000 },
      )
      const seeded = await page.evaluate(async () => {
        const probe = window.__sepzokHostProbe
        return probe.seedPlanArchiveApp()
      })
      if (!seeded?.id) {
        throw new Error(`plan-history: seed failed ${JSON.stringify(seeded)}`)
      }
      const opened = await page.evaluate(async (appId) => {
        return window.__sepzokHostProbe.openStudioEdit(appId)
      }, seeded.id)
      if (!opened || opened.ok !== true) {
        throw new Error(`plan-history: openStudioEdit failed ${JSON.stringify(opened)}`)
      }
      await foregroundRoot(page)
        .waitFor({ state: 'visible', timeout: 30_000 })
      return { appId: seeded.id, locale }
    },
    steps: {
      'open-history': defineActions([
        {
          actionId: 'before-history',
          type: 'move',
          title: history,
          captureStill: true,
          run: async (page, session) => {
            const root = foregroundRoot(page)
            await openMakeStep(root, 'plan')
            const key = root.locator('[data-testid="create-open-history"]')
            await key.waitFor({ state: 'visible', timeout: 15_000 })
            return session.docClick(page, key, { click: false, waitVisible: true })
          },
        },
        {
          actionId: 'open-history',
          type: 'click',
          title: history,
          captureStill: true,
          run: async (page, session) => {
            const root = foregroundRoot(page)
            const key = root.locator('[data-testid="create-open-history"]')
            await session.docClick(page, key, { waitVisible: true })
            const bands = root.locator('[data-testid="create-history-plans"]')
            await bands.waitFor({ state: 'visible', timeout: 10_000 })
            const row1 = bands.locator('[data-testid="create-history-plan-1"]')
            await row1.waitFor({ state: 'visible', timeout: 10_000 })
            if (!(await bands.locator('[data-testid="create-history-plan-2"]').count())) {
              throw new Error('plan-history: history face missing current edition 2')
            }
          },
        },
      ]),
      'open-edition': defineActions([
        {
          actionId: 'before-edition',
          type: 'move',
          title: edition1,
          captureStill: true,
          run: async (page, session) => {
            const root = foregroundRoot(page)
            const row = root.locator('[data-testid="create-history-plan-1"]')
            await row.waitFor({ state: 'visible', timeout: 10_000 })
            await row.scrollIntoViewIfNeeded()
            return session.docClick(page, row, { click: false, waitVisible: true })
          },
        },
        {
          actionId: 'open-edition',
          type: 'click',
          title: edition1,
          captureStill: true,
          run: async (page, session) => {
            const root = foregroundRoot(page)
            const row = root.locator('[data-testid="create-history-plan-1"]')
            await session.docClick(page, row, { waitVisible: true })
            const face = root.locator('[data-testid="create-plan-archive-subface"]')
            await face.waitFor({ state: 'visible', timeout: 15_000 })
            const body = ((await face.innerText()) || '').trim()
            if (!body.includes(pastStep)) {
              throw new Error(
                `plan-history: edition 1 missing past step, got ${body.slice(0, 200)}`,
              )
            }
            // Keep the face open for the still; assert closes it.
          },
        },
      ]),
    },
    async assert(page) {
      const root = foregroundRoot(page)
      const face = root.locator('[data-testid="create-plan-archive-subface"]')
      if (await face.count()) {
        await face
          .getByRole('button', { name: close, exact: true })
          .first()
          .click()
        await face.waitFor({ state: 'hidden', timeout: 10_000 })
      }
      const onHistory = await root.evaluate((host) => {
        const sheet =
          host.matches?.('.studio-create-sheet')
            ? host
            : host.querySelector?.('.studio-create-sheet')
        return sheet?.getAttribute('data-create-page') === 'history'
      })
      if (!onHistory) {
        throw new Error('plan-history: expected to stay on the history face')
      }
    },
  }
}

module.exports = { planHistoryFlow }
