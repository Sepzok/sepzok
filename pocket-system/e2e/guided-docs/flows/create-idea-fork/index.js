// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { clickBracket, defineActions } = require('../_util.js')
const { byName, gotoHost, previewFrame, foregroundStudio, studioByName } = require('../host.js')
const { openIdeaScopeAndFire, waitIdeaSpot } = require('../create-idea/pickIdeaScope.js')
const {
  revealCreateTranscript,
  openCreateLookPreview,
  confirmCreatePlanStart,
  waitCreatePlanAgentReady,
  assertUserTurn,
  waitUsableExpensePreview,
  prepareIdeaCreate,
  fillExpensePreview,
} = require('../create-expense/index.js')

const IDEA_TITLE = '记花销'

const FLOW_KEYS = [
  'studio.createIm.execute',
  'studio.createIm.forkIdea',
  'studio.createIm.useIdea',
  'chrome.createGuide.brief.start',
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
function createIdeaForkFlow(locale) {
  const t = copy(locale)
  const execute = t('studio.createIm.execute')
  const fork = t('studio.createIm.forkIdea')
  const useIdea = t('studio.createIm.useIdea')
  const start = t('chrome.createGuide.brief.start')

  return {
    id: `create-idea-fork-${locale}`,
    flowId: 'create-idea-fork',
    title: locale === 'en' ? 'Create idea fork e2e' : '创建：新建对话制作',
    articleIds: ['start-first', 'make-describe', 'make-preview'],
    locale,
    auth: 'session',
    extraQuery: { 'pocket-create-replay': 'expense-v1' },
    chapterTitles: {
      start: locale === 'en' ? 'Fork idea' : '新建对话制作',
      describe: locale === 'en' ? 'Make' : '开始制作',
      preview: locale === 'en' ? 'Preview' : '预览',
    },
    stepMeta: [
      { stepId: 'lucky', title: execute, chapterId: 'start' },
      { stepId: 'fork-idea', title: fork, chapterId: 'start' },
      { stepId: 'confirm-plan', title: start, chapterId: 'describe' },
      { stepId: 'fill-preview', title: locale === 'en' ? 'Fill 12 / coffee' : '预览填 12 / 咖啡', chapterId: 'preview' },
    ],
    async prepareState(page, _session, ctx) {
      return prepareIdeaCreate(page, locale, ctx, execute)
    },
    steps: {
      lucky: defineActions([
        {
          actionId: 'open-fire',
          type: 'custom',
          title: execute,
          run: async (page) => {
            await openIdeaScopeAndFire(page, locale, execute)
            const card = await waitIdeaSpot(page, IDEA_TITLE)
            const text = (await card.innerText()).trim()
            if (!text.includes(IDEA_TITLE)) {
              throw new Error(`create-idea-fork: first card missing ${IDEA_TITLE}\n${text}`)
            }
          },
        },
      ]),
      'fork-idea': clickBracket({
        beforeTitle: fork,
        clickTitle: fork,
        afterTitle: IDEA_TITLE,
        getTarget: (page) => byName(page, fork),
        prep: async (page) => {
          const more = foregroundStudio(page).locator('[data-testid="create-idea-more"]')
          await more.waitFor({ state: 'visible', timeout: 15_000 })
          await more.click()
          await byName(page, fork).waitFor({ state: 'visible', timeout: 8_000 })
        },
        getAfterTarget: (page) =>
          foregroundStudio(page).locator('.studio-create-sheet').filter({ visible: true }),
        afterWait: async (page) => {
          await revealCreateTranscript(page, t('studio.createIm.preview'), {
            skipComposerCheck: true,
          })
          await page.waitForFunction(
            (title) => {
              const fg = document.querySelector(
                '.studio-session-host[data-park-mode="foreground"]',
              )
              if (!fg) return false
              const busy = fg
                .querySelector('.studio-im-transcript')
                ?.getAttribute('aria-busy')
              if (busy === 'true') return false
              const text = (fg.textContent || '')
              const composer = String(
                fg.querySelector('.studio-create-sheet-foot textarea')?.value || '',
              )
              const files = JSON.stringify(
                window.__sepzokHostProbe?.studioPlanFiles?.() || {},
              )
              return (
                text.includes(title) ||
                composer.includes(title) ||
                files.includes(title)
              )
            },
            IDEA_TITLE,
            { timeout: 60_000 },
          )
          await waitCreatePlanAgentReady(page)
          const users = await foregroundStudio(page)
            .locator('.bubble-user .bubble-body')
            .allInnerTexts()
          if (users.some((row) => row.includes(useIdea))) {
            throw new Error(`create-idea-fork: first card treated as adopted\n${users.join('\n')}`)
          }
        },
      }),
      'confirm-plan': defineActions([
        {
          actionId: 'confirm',
          type: 'custom',
          title: start,
          run: async (page) => {
            await waitCreatePlanAgentReady(page)
            await confirmCreatePlanStart(page, t)
            await waitUsableExpensePreview(page, t)
            if (await studioByName(page, useIdea).count()) {
              throw new Error('create-idea-fork: use-idea still on the forked sheet')
            }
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
      const users = await foregroundStudio(page)
        .locator('.bubble-user .bubble-body')
        .allInnerTexts()
      if (users.some((row) => row.includes(useIdea))) {
        throw new Error('create-idea-fork assert: first idea adopted')
      }
      await assertUserTurn(page, IDEA_TITLE, 'fork seed')
    },
  }
}

module.exports = { createIdeaForkFlow }
