// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { previewFrame, foregroundStudio } = require('../host.js')
const {
  revealCreateTranscript,
  openCreateLookPreview,
  openCreatePlanEditor,
  assertUserTurn,
  waitUsableExpensePreview,
  confirmCreatePlanStart,
  prepareEmptyCreate,
  startMakingFromBriefNotes,
  BRIEF_PROMPT,
} = require('../create-expense/index.js')

const FLOW_KEYS = [
  'studio.action.send',
  'chrome.createGuide.brief.start',
  'studio.createIm.preview',
  'studio.createIm.plan',
  'studio.createPlan.ok',
  'chrome.common.close',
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
 * @param {(key: string) => string} t
 */
async function quotePlanStepWithoutSending(page, t) {
  await openCreatePlanEditor(page, t)
  const pin = page.locator('[data-testid="create-plan-pin"]')
  const panel = pin.locator('[data-testid="create-plan-panel"]')
  await panel.waitFor({ state: 'visible', timeout: 20_000 })
  if (await panel.locator('.studio-create-plan-add-row textarea').count()) {
    throw new Error('create-layout-iterate: plan page still has an add-row editor')
  }
  const item = panel.locator('.studio-create-plan-item-label').first()
  await item.waitFor({ state: 'visible', timeout: 10_000 })
  const label = ((await item.innerText()) || '').trim()
  if (!label) {
    throw new Error('create-layout-iterate: first plan step is empty')
  }
  await item.click()
  const quote = foregroundStudio(page).locator('[data-testid="create-plan-quote"]')
  await quote.waitFor({ state: 'visible', timeout: 5_000 })
  const quoteText = (await quote.innerText()).trim()
  if (!quoteText.includes(label)) {
    throw new Error(
      `create-layout-iterate: quote is "${quoteText}", want "${label}"`,
    )
  }
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function createLayoutIterateFlow(locale) {
  const t = copy(locale)
  const start = t('chrome.createGuide.brief.start')

  return {
    id: `create-layout-iterate-${locale}`,
    flowId: 'create-layout-iterate',
    title: locale === 'en' ? 'Quote a plan step in create' : '创建：点计划步骤引用',
    articleIds: ['start-first', 'make-describe', 'make-preview'],
    locale,
    auth: 'session',
    extraQuery: { 'pocket-create-replay': 'expense-v1' },
    chapterTitles: {
      start: locale === 'en' ? 'Start making' : '写出要做的事',
      describe: locale === 'en' ? 'Quote a step' : '点选步骤',
      preview: locale === 'en' ? 'Preview' : '预览',
    },
    stepMeta: [
      { stepId: 'send-brief', title: start, chapterId: 'start' },
      { stepId: 'note-plan', title: t('studio.createPlan.ok'), chapterId: 'describe' },
    ],
    async prepareState(page, _session, ctx) {
      return prepareEmptyCreate(page, locale, ctx)
    },
    steps: {
      'send-brief': defineActions([
        {
          actionId: 'before',
          type: 'move',
          title: start,
          captureStill: true,
          run: async (page, session) => {
            const inspire = foregroundStudio(page).locator(
              '[data-testid="create-inspire-open"]',
            )
            await inspire.waitFor({ state: 'visible', timeout: 10_000 })
            return session.docClick(page, inspire, {
              click: false,
              label: 'quiet-brief',
            })
          },
        },
        {
          actionId: 'click',
          type: 'custom',
          title: start,
          run: async (page) => {
            await startMakingFromBriefNotes(page, locale)
            await confirmCreatePlanStart(page, t)
            await waitUsableExpensePreview(page, t)
            await assertUserTurn(page, BRIEF_PROMPT, 'send brief')
            await openCreateLookPreview(page, t)
          },
        },
        {
          actionId: 'after',
          type: 'move',
          title: '记花销',
          captureStill: true,
          run: async (page, session) => {
            const h1 = previewFrame(page).locator('h1')
            await h1.waitFor({ state: 'visible', timeout: 45_000 })
            return session.docClick(page, h1, { click: false, label: '记花销' })
          },
        },
      ]),
      'note-plan': defineActions([
        {
          actionId: 'quote',
          type: 'custom',
          title: t('studio.createPlan.ok'),
          run: async (page) => {
            await quotePlanStepWithoutSending(page, t)
            await waitUsableExpensePreview(page, t, { skipStageAssert: true })
          },
        },
      ]),
    },
    async assert(page) {
      await revealCreateTranscript(page, t('studio.createIm.preview'))
      await openCreateLookPreview(page, t)
      await page.waitForFunction(
        () => {
          const iframe = document.querySelector('iframe.preview-frame')
          if (!(iframe instanceof HTMLIFrameElement)) return false
          const srcdoc = String(iframe.srcdoc || '')
          if (srcdoc.includes('pocket.expense.v1')) return true
          const doc = iframe.contentDocument
          if (!doc) return false
          return Boolean(
            doc.getElementById('sum') ||
              doc.querySelector('h1') ||
              (doc.documentElement?.innerHTML || '').includes('pocket.expense.v1'),
          )
        },
        null,
        { timeout: 45_000 },
      )
    },
  }
}

module.exports = { createLayoutIterateFlow }
