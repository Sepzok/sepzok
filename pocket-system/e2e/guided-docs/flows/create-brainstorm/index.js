// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { byName, foregroundStudio } = require('../host.js')
const {
  clickNamedButtonDom,
  clickIdeaSpotTap,
  ensureIdeaScopeOpen,
  waitIdeaSpot,
} = require('../create-idea/pickIdeaScope.js')
const { openCreateFromHome, waitCreatePlanAgentReady } = require('../create-expense/index.js')

const FLOW_KEYS = [
  'studio.createIm.scopePicks',
  'studio.createIm.refreshRandom',
  'studio.createIm.execute',
  'studio.createIm.kit',
  'studio.createIm.scopeTab.capabilities',
  'studio.createIm.scopeTab.actions',
  'studio.createIm.scopeTab.prefs',
  'studio.createIm.leavesDone',
]

for (const key of FLOW_KEYS) assertKeyInBothLocales(key)

/**
 * Open kit overlay and select a scope tab; used for soft-copyright stills.
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 * @param {string} tabKey hostCopy key for the tab label
 */
async function openKitScopeTab(page, locale, tabKey) {
  const root = foregroundStudio(page)
  await ensureIdeaScopeOpen(page, locale)
  const tabs = root.locator('.studio-create-im-scope-tabs')
  const kitOverlay = root.locator('[data-testid="create-idea-kit"]')
  if ((await tabs.count()) < 1 || !(await tabs.first().isVisible().catch(() => false))) {
    // Kit entry lives under ··· more menu (label 配套 / Kit).
    const more = root.locator('[data-testid="create-idea-more"]').filter({ visible: true })
    await more.first().waitFor({ state: 'visible', timeout: 15_000 })
    await more.first().click()
    const kitLabel = hostCopy(locale, 'studio.createIm.kit')
    const kitItem = byName(page, kitLabel).first()
    await kitItem.waitFor({ state: 'visible', timeout: 8_000 })
    await kitItem.click()
  }
  await kitOverlay.first().waitFor({ state: 'visible', timeout: 15_000 })
  await tabs.first().waitFor({ state: 'visible', timeout: 15_000 })
  const tabLabel = hostCopy(locale, tabKey)
  const tab = tabs
    .getByRole('tab', { name: tabLabel, exact: true })
    .filter({ visible: true })
    .first()
  await tab.click()
  await tab.waitFor({ state: 'visible', timeout: 5_000 })
  const selected = await tab.getAttribute('aria-selected')
  if (selected !== 'true') {
    throw new Error(`create-brainstorm: tab ${tabLabel} not selected`)
  }
  return tabs.first()
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function copy(locale) {
  return (key) => hostCopy(locale, key)
}

/**
 * Idea workbench: multi-level direction scope + floating idea card.
 * @param {'zh-CN' | 'en'} locale
 */
function createBrainstormFlow(locale) {
  const t = copy(locale)
  const scopePicks = t('studio.createIm.scopePicks')
  const refresh = t('studio.createIm.refreshRandom')
  const execute = t('studio.createIm.execute')
  const fixtureIdeaTitle = '记花销'

  return {
    id: `create-brainstorm-${locale}`,
    flowId: 'create-brainstorm',
    title: locale === 'en' ? 'Create idea workbench e2e' : '创作：方向列表出点子',
    articleIds: ['start-first', 'make-describe'],
    locale,
    auth: 'session',
    extraQuery: { 'pocket-create-replay': 'expense-v1' },
    chapterTitles: {
      start: locale === 'en' ? 'Direction list' : '方向列表',
      describe: locale === 'en' ? 'Start this idea' : '执行点子',
    },
    stepMeta: [
      {
        stepId: 'open-scope',
        title: scopePicks,
        chapterId: 'start',
        articleId: 'start-first',
      },
      {
        stepId: 'brainstorm',
        title: refresh,
        chapterId: 'start',
        articleId: 'start-first',
      },
      {
        stepId: 'scope-capability',
        title: t('studio.createIm.scopeTab.capabilities'),
        chapterId: 'start',
        articleId: 'start-first',
      },
      {
        stepId: 'scope-actions',
        title: t('studio.createIm.scopeTab.actions'),
        chapterId: 'start',
        articleId: 'start-first',
      },
      {
        stepId: 'scope-prefs',
        title: t('studio.createIm.scopeTab.prefs'),
        chapterId: 'start',
        articleId: 'start-first',
      },
      {
        stepId: 'adopt-mix',
        title: execute,
        chapterId: 'describe',
        articleId: 'make-describe',
      },
    ],
    async prepareState(page, _session, ctx) {
      await openCreateFromHome(page, locale, ctx)
      return { locale }
    },
    steps: {
      'open-scope': defineActions([
        {
          actionId: 'open',
          type: 'move',
          title: scopePicks,
          captureStill: true,
          run: async (page, session) => {
            const root = foregroundStudio(page)
            await root
              .locator(
                '[data-testid="create-process-page"] [data-testid="create-inspire-open"]',
              )
              .waitFor({ state: 'visible', timeout: 15_000 })
            await ensureIdeaScopeOpen(page, locale)
            await root
              .locator('[data-testid="create-idea-bench"]')
              .waitFor({ state: 'visible', timeout: 20_000 })
            if (await root.locator('[data-testid="create-idea-brief"]').isVisible().catch(() => false)) {
              throw new Error('create-brainstorm: quiet brief must hide after find-ideas')
            }
            await root
              .locator('[data-testid="create-idea-dirs"]')
              .waitFor({ state: 'visible', timeout: 10_000 })
            if ((await root.locator('[data-testid="create-idea-l1"]').count()) < 8) {
              throw new Error('create-brainstorm: L1 rows are missing')
            }
            if (await root.locator('[data-testid="create-idea-random"]').count()) {
              throw new Error('create-brainstorm: old random control must be gone')
            }
            if (await root.locator('[data-testid="create-idea-llm-pick"]').count()) {
              throw new Error('create-brainstorm: model-pick switch must be gone')
            }
            if (await root.locator('.studio-create-im-spark-fixed').count()) {
              throw new Error('create-brainstorm: fixed-direction block is still on the idea page')
            }
            if (await root.locator('.studio-create-im-spark-random').count()) {
              throw new Error('create-brainstorm: random-direction block is still on the idea page')
            }
            if (await root.locator('.studio-create-im-spark-mix-card').count()) {
              throw new Error('create-brainstorm: mix cards are still on the idea page')
            }
            const tabs = await root.locator('.studio-create-im-scope-tabs').count()
            if (tabs !== 0) {
              throw new Error('create-brainstorm: scope tabs must stay inside kit overlay')
            }
            const dirs = root.locator('[data-testid="create-idea-dirs"]')
            return session.docClick(page, dirs, { click: false, label: 'idea-dirs' })
          },
        },
      ]),
      'scope-capability': defineActions([
        {
          actionId: 'open',
          type: 'move',
          title: t('studio.createIm.scopeTab.capabilities'),
          captureStill: true,
          run: async (page, session) => {
            const panel = await openKitScopeTab(
              page,
              locale,
              'studio.createIm.scopeTab.capabilities',
            )
            return session.docClick(page, panel, {
              click: false,
              label: 'scope-capability',
            })
          },
        },
      ]),
      'scope-actions': defineActions([
        {
          actionId: 'open',
          type: 'move',
          title: t('studio.createIm.scopeTab.actions'),
          captureStill: true,
          run: async (page, session) => {
            const panel = await openKitScopeTab(
              page,
              locale,
              'studio.createIm.scopeTab.actions',
            )
            return session.docClick(page, panel, {
              click: false,
              label: 'scope-actions',
            })
          },
        },
      ]),
      'scope-prefs': defineActions([
        {
          actionId: 'open',
          type: 'move',
          title: t('studio.createIm.scopeTab.prefs'),
          captureStill: true,
          run: async (page, session) => {
            const panel = await openKitScopeTab(
              page,
              locale,
              'studio.createIm.scopeTab.prefs',
            )
            return session.docClick(page, panel, {
              click: false,
              label: 'scope-prefs',
            })
          },
        },
      ]),
      brainstorm: defineActions([
        {
          actionId: 'refresh',
          type: 'move',
          title: refresh,
          captureStill: true,
          run: async (page, session) => {
            const root = foregroundStudio(page)
            await root
              .locator('[data-testid="create-idea-dirs"]')
              .waitFor({ state: 'visible', timeout: 15_000 })
            // Pick an L1 as direction scope (wide menu), then generate.
            await root.locator('[data-testid="create-idea-scope"][data-scope-depth="1"]').first().click()
            if (await root.locator('[data-testid="create-idea-scope-dock"]').count()) {
              throw new Error('create-brainstorm: top scope dock must be gone')
            }
            await clickIdeaSpotTap(page)
            const spot = await waitIdeaSpot(page, fixtureIdeaTitle)
            return session.docClick(page, spot, { click: false, label: 'idea-spot' })
          },
        },
      ]),
      'adopt-mix': defineActions([
        {
          actionId: 'start',
          type: 'custom',
          title: execute,
          run: async (page) => {
            // Close kit overlay if still open from scope stills (toggle 配套).
            const root = foregroundStudio(page)
            const kitOverlay = root.locator('[data-testid="create-idea-kit"]')
            if (await kitOverlay.isVisible().catch(() => false)) {
              const more = root
                .locator('[data-testid="create-idea-more"]')
                .filter({ visible: true })
              await more.first().click()
              const kitLabel = hostCopy(locale, 'studio.createIm.kit')
              await byName(page, kitLabel).first().click()
              await kitOverlay.waitFor({ state: 'hidden', timeout: 8_000 })
            }
            const spot = await waitIdeaSpot(page, fixtureIdeaTitle)
            const text = (await spot.innerText()).trim()
            if (!text.includes(fixtureIdeaTitle)) {
              throw new Error(
                `create-brainstorm: spot missing ${fixtureIdeaTitle}\n${text}`,
              )
            }
            const startBtn = byName(page, execute).first()
            await startBtn.waitFor({ state: 'visible', timeout: 15_000 })
            await clickNamedButtonDom(page, execute)
            await waitCreatePlanAgentReady(page)
          },
        },
      ]),
    },
  }
}

module.exports = { createBrainstormFlow }
