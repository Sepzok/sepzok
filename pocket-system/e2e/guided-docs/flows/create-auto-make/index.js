// @ts-check
/**
 * Auto-start after a thin execute: Start making from an idea, do not click
 * plan confirm. expense-v1 plan phase only writes plans; layout writes
 * pocket.expense.v1. If the host never sends the start prompt, this fails.
 */
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { byName, previewFrame } = require('../host.js')
const {
  openIdeaScopeAndFire,
  clickNamedButtonDom,
  ensureIdeaScopeOpen,
  waitIdeaSpot,
} = require('../create-idea/pickIdeaScope.js')
const {
  openCreateLookPreview,
  waitUsableExpensePreview,
  assertNoEmptyAppWriteGate,
  waitCreatePlanAgentReady,
  openCreateFromHome,
  fillExpensePreview,
} = require('../create-expense/index.js')

const IDEA_TITLE = '记花销'

const FLOW_KEYS = [
  'studio.createIm.execute',
  'chrome.createGuide.brief.start',
  'studio.createIm.preview',
  'studio.createPlan.ok',
  'studio.createPlan.autoMakeAccept',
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
async function assertDidNotClickPlanStart(page) {
  const startVisible = await page.evaluate(() => {
    const fg = document.querySelector(
      '.studio-session-host[data-park-mode="foreground"]',
    )
    const opener = fg?.querySelector('[data-testid="create-foot-confirm-open"]')
    const visible = (el) =>
      el instanceof HTMLElement && el.getClientRects().length > 0
    if (visible(opener)) return true
    const panel = fg?.querySelector('[data-testid="create-foot-confirm-panel"]')
    const accept =
      panel instanceof HTMLElement
        ? panel.querySelector('[data-testid="create-plan-auto-make-accept"]')
        : null
    const confirm = fg?.querySelector(
      '[data-testid="create-foot-confirm"] [data-testid="create-plan-confirm"]',
    )
    return visible(accept) || visible(confirm)
  })
  if (startVisible) {
    throw new Error(
      'create-auto-make: plan start control still showing; auto-start did not take over',
    )
  }
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function createAutoMakeFlow(locale) {
  const t = copy(locale)
  const lucky = t('studio.createIm.execute')
  const start = t('studio.createIm.execute')

  return {
    id: `create-auto-make-${locale}`,
    flowId: 'create-auto-make',
    title:
      locale === 'en'
        ? 'Create auto-start after plan'
        : '创建：计划后自动开始做',
    articleIds: ['start-first', 'make-describe', 'make-preview'],
    locale,
    auth: 'session',
    extraQuery: {
      'pocket-create-replay': 'expense-v1',
      'pocket-create-auto-make': 'auto',
    },
    chapterTitles: {
      start: locale === 'en' ? 'Get an idea' : '生成创意',
      describe: locale === 'en' ? 'Start making' : '开始制作',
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
        stepId: 'start-making',
        title: start,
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
      await openCreateFromHome(page, locale, ctx)
      await ensureIdeaScopeOpen(page, locale)
      await byName(page, start).first().waitFor({ state: 'visible', timeout: 20_000 })
      await page.evaluate(() => {
        try {
          localStorage.setItem(
            'sepzok.studio.createPlanAutoMake.v1',
            JSON.stringify({ mode: 'auto' }),
          )
          window.dispatchEvent(new Event('pocket-create-plan-auto-make'))
        } catch {
          /* ignore */
        }
      })
      return { locale }
    },
    steps: {
      lucky: defineActions([
        {
          actionId: 'open-fire',
          type: 'custom',
          title: lucky,
          run: async (page) => {
            await openIdeaScopeAndFire(page, locale, lucky)
            await waitIdeaSpot(page, IDEA_TITLE)
          },
        },
      ]),
      'start-making': defineActions([
        {
          actionId: 'start',
          type: 'custom',
          title: start,
          run: async (page) => {
            const startBtn = byName(page, start).first()
            await startBtn.waitFor({ state: 'visible', timeout: 20_000 })
            await clickNamedButtonDom(page, start)
            await waitCreatePlanAgentReady(page)
            await assertNoEmptyAppWriteGate(page)
            await waitUsableExpensePreview(page, t)
            await assertDidNotClickPlanStart(page)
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
      let sum = ''
      try {
        sum = await previewFrame(page).locator('#sum').innerText()
      } catch {
        sum = ''
      }
      if (sum.includes('12')) return
      if (page.__androidSurface && typeof page.__androidConnectLivePreview === 'function') {
        const preview = await page.__androidConnectLivePreview()
        if (preview) {
          try {
            const evalLive =
              typeof preview.evalInLiveEntry === 'function'
                ? preview.evalInLiveEntry.bind(preview)
                : preview.eval.bind(preview)
            sum = String(
              await evalLive(`document.getElementById('sum')?.textContent || ''`),
            )
          } finally {
            preview.close()
          }
        }
      }
      if (sum.includes('12')) return
      throw new Error(
        `create-auto-make assert: expected 合计 12, got ${sum || '(no iframe)'}`,
      )
    },
  }
}

module.exports = {
  createAutoMakeFlow,
}
