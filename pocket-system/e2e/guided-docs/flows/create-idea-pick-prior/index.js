// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const {
  clickNamedButtonDom,
  openIdeaScopeAndFire,
  waitIdeaSpot,
} = require('../create-idea/pickIdeaScope.js')
const {
  assertUserTurn,
  waitUsableExpensePreview,
  waitCreatePlanAgentReady,
  confirmCreatePlanStart,
  prepareIdeaCreate,
  fillExpensePreview,
} = require('../create-expense/index.js')
const { foregroundStudio } = require('../host.js')

const FIRST_IDEA = '记花销'
const SECOND_IDEA = '喝水记录'

const FLOW_KEYS = [
  'studio.createIm.keep',
  'studio.createIm.keepList',
  'studio.createIm.execute',
  'studio.createPlan.ok',
  'studio.createIm.preview',
]

for (const key of FLOW_KEYS) assertKeyInBothLocales(key)

/**
 * @param {'zh-CN' | 'en'} locale
 */
function copy(locale) {
  return (key) => hostCopy(locale, key)
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function createIdeaPickPriorFlow(locale) {
  const t = copy(locale)
  const keep = t('studio.createIm.keep')
  const keepList = t('studio.createIm.keepList')
  const execute = t('studio.createIm.execute')
  const confirmPlan = t('studio.createPlan.ok')

  return {
    id: `create-idea-pick-prior-${locale}`,
    flowId: 'create-idea-pick-prior',
    title: locale === 'en' ? 'Create: use a saved earlier idea' : '创建：执行收藏里更早的点子',
    articleIds: ['start-first', 'make-describe', 'make-preview'],
    locale,
    auth: 'session',
    extraQuery: { 'pocket-create-replay': 'expense-v1' },
    chapterTitles: {
      start: locale === 'en' ? 'Save then next' : '收藏后下一条',
      describe: locale === 'en' ? 'Start the saved idea' : '执行收藏',
      preview: locale === 'en' ? 'Preview' : '预览',
    },
    stepMeta: [
      { stepId: 'lucky', title: keep, chapterId: 'start' },
      { stepId: 'lucky-again', title: keep, chapterId: 'start' },
      { stepId: 'use-prior', title: execute, chapterId: 'describe' },
      { stepId: 'confirm-plan', title: confirmPlan, chapterId: 'describe' },
      {
        stepId: 'fill-preview',
        title: locale === 'en' ? 'Fill 12 / coffee' : '预览填 12 / 咖啡',
        chapterId: 'preview',
      },
    ],
    async prepareState(page, _session, ctx) {
      return prepareIdeaCreate(page, locale, ctx, keep)
    },
    steps: {
      lucky: defineActions([
        {
          actionId: 'open-fire',
          type: 'custom',
          title: keep,
          run: async (page) => {
            await openIdeaScopeAndFire(page, locale, keep)
            await waitIdeaSpot(page, FIRST_IDEA)
          },
        },
      ]),
      'lucky-again': defineActions([
        {
          actionId: 'again',
          type: 'custom',
          title: keep,
          run: async (page) => {
            await clickNamedButtonDom(page, keep)
            const card = await waitIdeaSpot(page, SECOND_IDEA)
            const text = (await card.innerText()).trim()
            if (text.includes(FIRST_IDEA)) {
              throw new Error(
                `create-idea-pick-prior: spot still shows ${FIRST_IDEA} after keep`,
              )
            }
          },
        },
      ]),
      'use-prior': defineActions([
        {
          actionId: 'use-first',
          type: 'custom',
          title: execute,
          run: async (page) => {
            const listBtn = foregroundStudio(page)
              .locator('.studio-create-im-commands button')
              .filter({ hasText: keepList })
              .first()
            await listBtn.waitFor({ state: 'visible', timeout: 15_000 })
            await listBtn.click()
            const row = foregroundStudio(page)
              .locator('.studio-idea-keep-row')
              .filter({ hasText: FIRST_IDEA })
              .first()
            await row.waitFor({ state: 'visible', timeout: 15_000 })
            await row.getByRole('button', { name: execute, exact: true }).click()
            await waitCreatePlanAgentReady(page)
            await assertUserTurn(
              page,
              locale === 'en' ? 'Start making' : '开始制作',
              'use idea',
            )
            await assertUserTurn(page, FIRST_IDEA, 'first idea title')
            const users = await foregroundStudio(page)
              .locator('.bubble-user .bubble-body')
              .allInnerTexts()
            const useLine =
              users.find((rowText) => rowText.includes(FIRST_IDEA)) ?? ''
            if (useLine.includes(SECOND_IDEA)) {
              throw new Error(
                `create-idea-pick-prior: use turn still names ${SECOND_IDEA}\n${useLine}`,
              )
            }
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
            await confirmCreatePlanStart(page, t)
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
            await fillExpensePreview(page)
          },
        },
      ]),
    },
    async assert(page) {
      await assertUserTurn(page, FIRST_IDEA, 'first idea title')
      const users = await foregroundStudio(page)
        .locator('.bubble-user .bubble-body')
        .allInnerTexts()
      const useLine = users.find((row) => row.includes(FIRST_IDEA)) ?? ''
      if (useLine.includes(SECOND_IDEA)) {
        throw new Error(
          `create-idea-pick-prior assert: later idea leaked into use turn\n${useLine}`,
        )
      }
    },
  }
}

module.exports = { createIdeaPickPriorFlow }
