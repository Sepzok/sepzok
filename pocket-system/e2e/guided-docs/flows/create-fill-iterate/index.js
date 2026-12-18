// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { previewFrame, foregroundStudio, studioByName } = require('../host.js')
const {
  revealCreateTranscript,
  openCreateLookPreview,
  assertUserTurn,
  waitUsableExpensePreview,
  confirmCreatePlanStart,
  prepareEmptyCreate,
  startMakingFromBriefNotes,
  BRIEF_PROMPT,
  typeCreateComposer,
} = require('../create-expense/index.js')

const FLOW_KEYS = [
  'studio.action.send',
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
 * @param {import('playwright').Page} page
 * @param {(key: string) => string} t
 * @param {string} text
 */
async function typeIterateNote(page, t, text) {
  await typeCreateComposer(page, text)
  await studioByName(page, t('studio.action.send')).click()
  await foregroundStudio(page)
    .locator('.bubble-user .bubble-body')
    .filter({ hasText: text })
    .first()
    .waitFor({ state: 'visible', timeout: 20_000 })
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function createFillIterateFlow(locale) {
  const t = copy(locale)
  const start = t('chrome.createGuide.brief.start')

  return {
    id: `create-fill-iterate-${locale}`,
    flowId: 'create-fill-iterate',
    title: locale === 'en' ? 'Create iterate after first version' : '创建：第一版后再改',
    articleIds: ['start-first', 'make-describe', 'make-preview'],
    locale,
    auth: 'session',
    extraQuery: { 'pocket-create-replay': 'expense-v1' },
    chapterTitles: {
      start: locale === 'en' ? 'Start making' : '写出要做的事',
      describe: locale === 'en' ? 'First version' : '第一版',
      preview: locale === 'en' ? 'Change preview' : '预览再改',
    },
    stepMeta: [
      { stepId: 'send-brief', title: start, chapterId: 'start' },
      { stepId: 'iterate-fill', title: locale === 'en' ? 'Larger total' : '合计大一点', chapterId: 'preview' },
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
      'iterate-fill': defineActions([
        {
          actionId: 'type',
          type: 'move',
          title: locale === 'en' ? 'Larger total' : '合计大一点',
          captureStill: true,
          run: async (page, session) => {
            await revealCreateTranscript(page, t('studio.createIm.preview'))
            await typeIterateNote(page, t, '合计大一点')
            await assertUserTurn(page, '合计大一点', 'fill iterate')
            // Soft-copyright「修改」: process/transcript with iterate note visible.
            // Prefer a stable sheet target — bubble may remount while busy.
            const sheet = foregroundStudio(page)
              .locator('.studio-create-sheet')
              .filter({ visible: true })
              .first()
            await sheet.waitFor({ state: 'visible', timeout: 15_000 })
            const still = await session.docClick(page, sheet, {
              click: false,
              label: 'iterate-turn',
            })
            await page.waitForFunction(
              () =>
                document.querySelector(
                  '.studio-session-host[data-park-mode="foreground"] .studio-im-transcript',
                )?.getAttribute('aria-busy') !== 'true',
              null,
              { timeout: 90_000 },
            )
            await openCreateLookPreview(page, t)
            const frame = previewFrame(page)
            await frame.locator('#sum').waitFor({ state: 'visible', timeout: 90_000 })
            await page.waitForFunction(
              () => {
                const fg = document.querySelector(
                  '.studio-session-host[data-park-mode="foreground"]',
                )
                const iframe = fg?.querySelector('iframe.preview-frame')
                const srcdoc =
                  iframe && 'srcdoc' in iframe ? String(iframe.srcdoc || '') : ''
                if (srcdoc.includes('1.65rem')) return true
                const doc =
                  iframe instanceof HTMLIFrameElement ? iframe.contentDocument : null
                if (!doc) return false
                if ((doc.documentElement?.innerHTML || '').includes('1.65rem')) {
                  return true
                }
                const sum = doc.getElementById('sum')
                if (!sum) return false
                const px = Number.parseFloat(getComputedStyle(sum).fontSize)
                return Number.isFinite(px) && px >= 26
              },
              null,
              { timeout: 90_000 },
            )
            return still
          },
        },
      ]),
    },
    async assert(page) {
      await assertUserTurn(page, '合计大一点', 'fill iterate')
    },
  }
}

module.exports = { createFillIterateFlow }
