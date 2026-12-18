// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { byName, gotoHost, previewFrame, foregroundStudio } = require('../host.js')
const {
  clickNamedButtonDom,
  ensureIdeaScopeOpen,
  waitIdeaSpot,
  clickIdeaSpotTap,
} = require('./pickIdeaScope.js')
const {
  revealCreateTranscript,
  openCreateLookPreview,
  assertUserTurn,
  waitUsableExpensePreview,
  waitCreatePlanAgentReady,
  confirmCreatePlanStart,
  assertNoEmptyAppWriteGate,
  prepareIdeaCreate,
  fillExpensePreview,
} = require('../create-expense/index.js')
const IDEA_TITLE = '记花销'

const FLOW_KEYS = [
  'studio.createIm.execute',
  'studio.createPlan.ok',
  'studio.createIm.preview',
  'studio.createIm.plan',
  'studio.nav.back',
]

for (const key of FLOW_KEYS) assertKeyInBothLocales(key)

/**
 * @param {'zh-CN' | 'en'} locale
 */
function copy(locale) {
  return (key) => hostCopy(locale, key)
}

/**
 * @param {import('playwright').Page} page
 */
function ideaCards(page) {
  return foregroundStudio(page).locator('.bubble-idea').filter({ visible: true })
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function createIdeaFlow(locale) {
  const t = copy(locale)
  const lucky = t('studio.createIm.discard')
  const useIdea = t('studio.createIm.execute')
  const confirmPlan = t('studio.createPlan.ok')

  return {
    id: `create-idea-${locale}`,
    flowId: 'create-idea',
    title: locale === 'en' ? 'Create idea e2e' : '创建：生成创意',
    articleIds: ['start-first', 'make-describe', 'make-preview'],
    locale,
    auth: 'session',
    extraQuery: { 'pocket-create-replay': 'expense-v1' },
    chapterTitles: {
      start: locale === 'en' ? 'Get an idea' : '生成创意',
      describe: locale === 'en' ? 'Use this idea' : '就用这个',
      preview: locale === 'en' ? 'Preview' : '预览',
    },
    stepMeta: [
      {
        stepId: 'lucky',
        title: lucky,
        chapterId: 'start',
        articleId: 'start-first',
      },
      {
        stepId: 'use-idea',
        title: useIdea,
        chapterId: 'describe',
        articleId: 'make-describe',
      },
      {
        stepId: 'confirm-plan',
        title: confirmPlan,
        chapterId: 'describe',
        articleId: 'make-describe',
      },
      {
        stepId: 'fill-preview',
        title: locale === 'en' ? 'Fill 12 / coffee' : '预览填 12 / 咖啡',
        chapterId: 'preview',
        articleId: 'make-preview',
      },
    ],
    async prepareState(page, _session, ctx) {
      return prepareIdeaCreate(page, locale, ctx, lucky)
    },
    steps: {
      lucky: defineActions([
        {
          actionId: 'open-fire',
          type: 'move',
          title: lucky,
          captureStill: true,
          run: async (page, session) => {
            await ensureIdeaScopeOpen(page, locale)
            await clickIdeaSpotTap(page)
            const card = await waitIdeaSpot(page, IDEA_TITLE)
            const execBtn = byName(page, useIdea).first()
            await execBtn.waitFor({
              state: 'visible',
              timeout: 60_000,
            })
            const text = (await card.innerText()).trim()
            if (!text.includes(IDEA_TITLE)) {
              throw new Error(`create-idea: idea card missing ${IDEA_TITLE}\n${text}`)
            }
            // Soft-copyright「讨论」: idea card + 执行 visible on idea page.
            return session.docClick(page, card, {
              click: false,
              label: 'idea-spot',
            })
          },
        },
      ]),
      'use-idea': defineActions([
        {
          actionId: 'use',
          type: 'move',
          title: useIdea,
          captureStill: true,
          run: async (page, session) => {
            await clickNamedButtonDom(page, useIdea)
            await waitCreatePlanAgentReady(page)
            await revealCreateTranscript(page, t('studio.createIm.preview'))
            const users = await foregroundStudio(page)
              .locator('.bubble-user .bubble-body')
              .allInnerTexts()
            const useLine = users.find((row) => row.includes(IDEA_TITLE)) ?? ''
            if (!useLine) {
              throw new Error(
                `create-idea: adopt turn missing ${IDEA_TITLE}\n${users.join('\n')}`,
              )
            }
            if (
              /按这份计划开始做|Start from this plan/.test(useLine)
            ) {
              throw new Error(
                `create-idea: adopting an idea entered execute\n${useLine}`,
              )
            }
            // Soft-copyright「创意→执行」: process dock page after adopt.
            const processPage = foregroundStudio(page)
              .locator(
                '[data-testid="create-process-page"], [data-testid="create-stage-process-log"], [data-testid="create-plan-page"]',
              )
              .filter({ visible: true })
              .first()
            await processPage.waitFor({ state: 'visible', timeout: 30_000 })
            return session.docClick(page, processPage, {
              click: false,
              label: 'process-after-execute',
            })
          },
        },
      ]),
      'confirm-plan': defineActions([
        {
          actionId: 'confirm',
          type: 'custom',
          title: confirmPlan,
          run: async (page) => {
            await waitCreatePlanAgentReady(page)
            await assertNoEmptyAppWriteGate(page)
            await confirmCreatePlanStart(page, t)
            await assertNoEmptyAppWriteGate(page)
            await waitUsableExpensePreview(page, t)
          },
        },
      ]),
      'fill-preview': defineActions([
        {
          actionId: 'fill',
          type: 'custom',
          title: '12 / 咖啡',
          run: async (page) => {
            if (
              !(await page
                .locator('[data-testid="create-preview-pane"]:not([hidden])')
                .count())
            ) {
              await openCreateLookPreview(page, t)
            }
            await fillExpensePreview(page)
          },
        },
      ]),
    },
    async assert(page) {
      await revealCreateTranscript(page, t('studio.createIm.preview'))
      const n = await ideaCards(page).count()
      if (n > 1) {
        throw new Error(`create-idea assert: expected at most 1 idea card, got ${n}`)
      }
      await assertUserTurn(
        page,
        locale === 'en' ? 'Start making' : '开始制作',
        'use idea',
      )
      await assertUserTurn(page, IDEA_TITLE, 'adopted title')
    },
  }
}

module.exports = { createIdeaFlow }
