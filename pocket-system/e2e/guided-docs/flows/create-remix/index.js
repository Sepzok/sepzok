// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { clickBracket, defineActions } = require('../_util.js')
const { byName, gotoHost, previewFrame, tab, waitDock, foregroundStudio } = require('../host.js')
const {
  revealCreateTranscript,
  openCreateLookPreview,
  confirmCreatePlanStart,
  waitCreatePlanAgentReady,
  assertUserTurn,
  waitUsableExpensePreview,
  fillExpensePreview,
} = require('../create-expense/index.js')

const LEDGER_PREFIX = 'sepzok-ledger'

const FLOW_KEYS = [
  'chrome.empty.home.same',
  'chrome.tab.discover',
  'chrome.createGuide.brief.start',
  'studio.createIm.preview',
  'studio.createIm.askCategory',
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
function createRemixFlow(locale) {
  const t = copy(locale)
  const same = t('chrome.empty.home.same')
  const start = t('chrome.createGuide.brief.start')
  const categoryAsk = t('studio.createIm.askCategory')
  const ledgerSeed = locale === 'en' ? 'backdate' : '补记日期'

  return {
    id: `create-remix-${locale}`,
    flowId: 'create-remix',
    title: locale === 'en' ? 'Create remix e2e' : '创建：做同款',
    articleIds: ['start-first', 'make-describe', 'make-preview'],
    locale,
    auth: 'session',
    extraQuery: { 'pocket-create-replay': 'remix-v1' },
    chapterTitles: {
      start: locale === 'en' ? 'Remix' : '做同款',
      describe: locale === 'en' ? 'Start making' : '开始制作',
      preview: locale === 'en' ? 'Preview' : '预览',
    },
    stepMeta: [
      { stepId: 'open-discover', title: t('chrome.tab.discover'), chapterId: 'start' },
      { stepId: 'click-remix', title: same, chapterId: 'start' },
      { stepId: 'fill-preview', title: locale === 'en' ? 'Fill 12 / coffee' : '预览填 12 / 咖啡', chapterId: 'preview' },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, {
        locale,
        auth: 'session',
        extra: { 'pocket-create-replay': 'remix-v1' },
      })
      await waitDock(page, locale)
      const sheet = page.locator('.studio-create-sheet').filter({ visible: true })
      if (await sheet.count()) {
        throw new Error('create-remix: remix query must not open Studio')
      }
      return { locale }
    },
    steps: {
      'open-discover': clickBracket({
        beforeTitle: t('chrome.tab.discover'),
        clickTitle: t('chrome.tab.discover'),
        afterTitle: same,
        getTarget: (page) => tab(page, 'discover'),
        getAfterTarget: (page) =>
          page.locator('.discover-page .home-remix-card[data-example="sepzok-ledger"]'),
        afterWait: async (page) => {
          await page
            .locator('.discover-page .home-remix-card[data-example="sepzok-ledger"]')
            .first()
            .waitFor({ state: 'visible', timeout: 25_000 })
        },
      }),
      'click-remix': clickBracket({
        beforeTitle: same,
        clickTitle: same,
        afterTitle: '记花销',
        getTarget: (page) =>
          page.locator('.discover-page .home-remix-card[data-example="sepzok-ledger"]'),
        getAfterTarget: (page) =>
          page.locator('.studio-create-sheet').filter({ visible: true }).first(),
        afterWait: async (page) => {
          const sheet = page.locator('.studio-create-sheet').filter({ visible: true })
          const body = await sheet.innerText()
          if (body.includes(categoryAsk)) {
            throw new Error('create-remix: remix must skip category ask')
          }
          await waitCreatePlanAgentReady(page)
          await revealCreateTranscript(page, t('studio.createIm.preview'))
          const users = await foregroundStudio(page)
            .locator('.bubble-user .bubble-body')
            .allInnerTexts()
          const files = await page.evaluate(() => {
            const probe = window.__sepzokHostProbe
            return JSON.stringify(probe?.studioPlanFiles?.() || {})
          })
          const joined = `${body}\n${users.join('\n')}\n${files}`
          if (!joined.includes(ledgerSeed) && !joined.includes(LEDGER_PREFIX)) {
            throw new Error(`create-remix: brief missing catalog seed\n${joined}`)
          }
          await confirmCreatePlanStart(page, t)
          await waitUsableExpensePreview(page, t)
        },
      }),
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
      const sheet = await page.locator('.studio-create-sheet').filter({ visible: true }).innerText()
      if (sheet.includes(categoryAsk)) {
        throw new Error('create-remix assert: category ask leaked')
      }
      await revealCreateTranscript(page, t('studio.createIm.preview'))
      const users = await foregroundStudio(page)
        .locator('.bubble-user .bubble-body')
        .allInnerTexts()
      const files = await page.evaluate(() => {
        const probe = window.__sepzokHostProbe
        return JSON.stringify(probe?.studioPlanFiles?.() || {})
      })
      const joined = `${sheet}\n${users.join('\n')}\n${files}`
      if (!joined.includes(ledgerSeed) && !joined.includes(LEDGER_PREFIX)) {
        throw new Error(`create-remix assert: catalog seed missing\n${joined}`)
      }
    },
  }
}

module.exports = { createRemixFlow }
