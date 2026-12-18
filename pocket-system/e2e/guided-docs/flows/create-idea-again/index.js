// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, previewFrame, foregroundStudio } = require('../host.js')
const {
  openIdeaScopeAndFire,
  clickNamedButtonDom,
  clickLuckyDom,
  waitIdeaSpot,
} = require('../create-idea/pickIdeaScope.js')
const {
  revealCreateTranscript,
  openCreateLookPreview,
  assertUserTurn,
  waitUsableExpensePreview,
  waitCreatePlanAgentReady,
  confirmCreatePlanStart,
  prepareIdeaCreate,
  fillExpensePreview,
} = require('../create-expense/index.js')

const FIRST_IDEA = '记花销'
const SECOND_IDEA = '喝水记录'

const FLOW_KEYS = [
  'studio.createIm.discard',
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
function createIdeaAgainFlow(locale) {
  const t = copy(locale)
  const discard = t('studio.createIm.discard')
  const execute = t('studio.createIm.execute')
  const confirmPlan = t('studio.createPlan.ok')

  return {
    id: `create-idea-again-${locale}`,
    flowId: 'create-idea-again',
    title: locale === 'en' ? 'Create idea again e2e' : '创建：再出一条点子',
    articleIds: ['start-first', 'make-describe', 'make-preview'],
    locale,
    auth: 'session',
    extraQuery: { 'pocket-create-replay': 'expense-v1' },
    chapterTitles: {
      start: locale === 'en' ? 'Another idea' : '丢弃换下一条',
      describe: locale === 'en' ? 'Use this idea' : '执行',
      preview: locale === 'en' ? 'Preview' : '预览',
    },
    stepMeta: [
      { stepId: 'lucky', title: discard, chapterId: 'start' },
      { stepId: 'lucky-again', title: discard, chapterId: 'start' },
      { stepId: 'use-idea', title: execute, chapterId: 'describe' },
      { stepId: 'confirm-plan', title: confirmPlan, chapterId: 'describe' },
      { stepId: 'fill-preview', title: locale === 'en' ? 'Fill 12 / coffee' : '预览填 12 / 咖啡', chapterId: 'preview' },
    ],
    async prepareState(page, _session, ctx) {
      return prepareIdeaCreate(page, locale, ctx, discard)
    },
    steps: {
      lucky: defineActions([
        {
          actionId: 'open-fire',
          type: 'custom',
          title: discard,
          run: async (page) => {
            await openIdeaScopeAndFire(page, locale, discard)
            const card = await waitIdeaSpot(page, FIRST_IDEA)
            const text = (await card.innerText()).trim()
            if (!text.includes(FIRST_IDEA)) {
              throw new Error(`create-idea-again: first card missing ${FIRST_IDEA}\n${text}`)
            }
          },
        },
      ]),
      'lucky-again': defineActions([
        {
          actionId: 'again',
          type: 'custom',
          title: discard,
          run: async (page) => {
            await clickLuckyDom(page, discard)
            const card = await waitIdeaSpot(page, SECOND_IDEA)
            const text = (await card.innerText()).trim()
            if (!text.includes(SECOND_IDEA)) {
              throw new Error(`create-idea-again: latest card missing ${SECOND_IDEA}\n${text}`)
            }
            if (text.includes(FIRST_IDEA)) {
              throw new Error(`create-idea-again: latest card still shows ${FIRST_IDEA}\n${text}`)
            }
          },
        },
      ]),
      'use-idea': defineActions([
        {
          actionId: 'use',
          type: 'custom',
          title: execute,
          run: async (page) => {
            await clickNamedButtonDom(page, execute)
            await waitCreatePlanAgentReady(page)
            await assertUserTurn(
              page,
              locale === 'en' ? 'Start making' : '开始制作',
              'use idea',
            )
            await assertUserTurn(page, SECOND_IDEA, 'latest idea title')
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
      await revealCreateTranscript(page, t('studio.createIm.preview'))
      await assertUserTurn(page, SECOND_IDEA, 'latest idea title')
    },
  }
}

module.exports = { createIdeaAgainFlow }
