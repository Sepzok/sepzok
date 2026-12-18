// @ts-check
/**
 * Create execute stickiness × plan-foot chrome × iterate opener.
 * Locks data-create-executing and ask/manual bars — not user-visible phase labels.
 *
 * Uses the idea-spot path (same as create-auto-make). Quiet-brief notes →
 * Start making is a separate product path and is not required for this chrome contract.
 */
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { byName, foregroundStudio } = require('../host.js')
const {
  openIdeaScopeAndFire,
  clickNamedButtonDom,
  ensureIdeaScopeOpen,
  waitIdeaSpot,
} = require('../create-idea/pickIdeaScope.js')
const { openMakeStep } = require('../createTabs.js')
const {
  prepareEmptyCreate,
  openCreateFromHome,
  waitCreatePlanAgentReady,
  waitCreatePlanPin,
  assertNoEmptyAppWriteGate,
  waitUsableExpensePreview,
  leaveToHomeDock,
} = require('../create-expense/index.js')
const {
  ensureCreateFootConfirmOpen,
  createFootConfirmAction,
} = require('../createFootConfirm.js')

const IDEA_TITLE = '记花销'

const FLOW_KEYS = [
  'studio.createPlan.autoMakeAsk',
  'studio.createPlan.autoMakeAccept',
  'studio.createPlan.autoMakeDecline',
  'studio.createPlan.start',
  'studio.createIm.extraNotes',
  'studio.createIm.execute',
  'chrome.createGuide.brief.start',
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
function workSheet(page) {
  return foregroundStudio(page).locator(
    '[data-testid="create-work-sheet"]',
  )
}

/**
 * @param {import('playwright').Page} page
 * @param {'0' | '1'} want
 */
async function assertExecuting(page, want) {
  const sheet = workSheet(page)
  await sheet.waitFor({ state: 'visible', timeout: 15_000 })
  const attr = await sheet.getAttribute('data-create-executing')
  if (attr !== want) {
    throw new Error(
      `create-work-chrome: data-create-executing="${attr}", want "${want}"`,
    )
  }
}

/**
 * @param {import('playwright').Page} page
 */
async function assertNoModeLabels(page) {
  const bad = await page.evaluate(() => {
    const fg = document.querySelector(
      '.studio-session-host[data-park-mode="foreground"]',
    )
    const text = fg?.innerText || ''
    if (text.includes('讨论模式') || text.includes('内部模式')) {
      return text.slice(0, 200)
    }
    if (/Discussion mode|Internal mode/i.test(text)) return text.slice(0, 200)
    return ''
  })
  if (bad) {
    throw new Error(`create-work-chrome: mode label leaked: ${bad}`)
  }
}

/**
 * After execute, the ask bar stays hidden.
 * While the page is still the blank starter,「开始做」stays.
 * After the first version lands, that button goes away.
 *
 * @param {import('playwright').Page} page
 */
async function assertMakeFootMatchesPhase(page) {
  const root = foregroundStudio(page)
  const ask = root.locator(
    '[data-testid="create-foot-confirm-panel"] [data-testid="create-plan-auto-make-ask"]',
  )
  if (await ask.isVisible().catch(() => false)) {
    throw new Error('create-work-chrome: ask bar still visible after execute')
  }
  const starter = await page.evaluate(() => {
    const html =
      window.__sepzokHostProbe?.studioPlanFiles?.()?.['index.html'] || ''
    return (
      html.includes('data-pocket-empty-starter') ||
      /<main\b[^>]*\bid=["']app["'][^>]*>\s*<h1>[^<]*<\/h1>\s*<p>[^<]*<\/p>\s*<\/main>/i.test(
        html,
      )
    )
  })
  const opener = root.locator('[data-testid="create-foot-confirm-open"]')
  const openerVisible = await opener.isVisible().catch(() => false)
  const pinnedStart = await root
    .locator('[data-testid="create-foot-confirm"] [data-testid="create-plan-confirm"]')
    .isVisible()
    .catch(() => false)
  const executing = await page
    .locator('[data-testid="create-work-sheet"]')
    .first()
    .getAttribute('data-create-executing')
  if (starter && executing !== '1' && !openerVisible && !pinnedStart) {
    throw new Error(
      'create-work-chrome: 确认 hidden while the page is still the blank starter',
    )
  }
  if (starter && (executing === '1' || (pinnedStart && !openerVisible))) return
  if (starter) {
    await ensureCreateFootConfirmOpen(page)
    const confirm = createFootConfirmAction(page, 'create-plan-confirm')
    if (!(await confirm.isVisible().catch(() => false))) {
      throw new Error(
        'create-work-chrome: 开始做 missing in confirm panel while blank starter',
      )
    }
  }
  if (!starter && openerVisible) {
    await ensureCreateFootConfirmOpen(page)
    const confirm = createFootConfirmAction(page, 'create-plan-confirm')
    if (await confirm.isVisible().catch(() => false)) {
      throw new Error(
        'create-work-chrome: 开始做 still visible after the first version',
      )
    }
  }
}

/**
 * @param {import('playwright').Page} page
 */
async function waitAskBar(page) {
  const root = foregroundStudio(page)
  await openMakeStep(root, 'plan')
  await waitCreatePlanPin(page)
  await root
    .locator('[data-testid="create-foot-confirm-open"]')
    .waitFor({ state: 'visible', timeout: 45_000 })
  await ensureCreateFootConfirmOpen(page)
  const ask = createFootConfirmAction(page, 'create-plan-auto-make-ask')
  await ask.waitFor({ state: 'visible', timeout: 15_000 })
  const confirm = createFootConfirmAction(page, 'create-plan-confirm')
  if (await confirm.isVisible().catch(() => false)) {
    throw new Error('create-work-chrome: confirm visible together with ask')
  }
  return ask
}

/**
 * @param {import('playwright').Page} page
 */
async function waitManualConfirm(page) {
  const root = foregroundStudio(page)
  await openMakeStep(root, 'plan')
  await waitCreatePlanPin(page)
  await page.waitForFunction(() => {
    const visible = (el) =>
      el instanceof HTMLElement && el.getClientRects().length > 0
    return (
      visible(document.querySelector('[data-testid="create-foot-confirm-open"]')) ||
      visible(
        document.querySelector(
          '[data-testid="create-foot-confirm"] [data-testid="create-plan-confirm"]',
        ),
      )
    )
  }, null, { timeout: 45_000 })
  if (
    await root
      .locator('[data-testid="create-foot-confirm-open"]')
      .isVisible()
      .catch(() => false)
  ) {
    await ensureCreateFootConfirmOpen(page)
  }
  const confirm = createFootConfirmAction(page, 'create-plan-confirm')
  await confirm.waitFor({ state: 'visible', timeout: 45_000 })
  await page.waitForFunction(() => {
    const el = document.querySelector(
      '[data-testid="create-foot-confirm"] [data-testid="create-plan-confirm"]',
    )
    return el instanceof HTMLButtonElement && !el.disabled
  }, null, { timeout: 90_000 })
  const ask = createFootConfirmAction(page, 'create-plan-auto-make-ask')
  if (await ask.isVisible().catch(() => false)) {
    throw new Error('create-work-chrome: ask visible in manual mode')
  }
  return confirm
}

/**
 * @param {import('playwright').Page} page
 * @param {'ask' | 'manual' | 'auto'} mode
 */
async function setAutoMakePref(page, mode) {
  await page.evaluate((value) => {
    try {
      localStorage.setItem(
        'sepzok.studio.createPlanAutoMake.v1',
        JSON.stringify({ mode: value }),
      )
      window.dispatchEvent(new Event('pocket-create-plan-auto-make'))
    } catch {
      /* ignore */
    }
  }, mode)
}

/**
 * Idea spot →「开始制作」/ execute (same entry as create-auto-make).
 * Leaves plan chrome according to auto-make pref (ask / manual / auto).
 *
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function makeFromIdeaSpot(page, locale) {
  const execute = hostCopy(locale, 'studio.createIm.execute')
  const startMaking = hostCopy(locale, 'chrome.createGuide.brief.start')
  await ensureIdeaScopeOpen(page, locale)
  await openIdeaScopeAndFire(page, locale, execute)
  await waitIdeaSpot(page, IDEA_TITLE)
  const startBtn = byName(page, execute).first()
  const briefStart = byName(page, startMaking).first()
  if (await startBtn.isVisible().catch(() => false)) {
    await clickNamedButtonDom(page, execute)
  } else {
    await briefStart.waitFor({ state: 'visible', timeout: 20_000 })
    await clickNamedButtonDom(page, startMaking)
  }
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function createWorkChromeFlow(locale) {
  const t = copy(locale)

  return {
    id: `create-work-chrome-${locale}`,
    flowId: 'create-work-chrome',
    title:
      locale === 'en'
        ? 'Create: execute chrome and plan foot'
        : '创建：执行状态与计划脚栏',
    articleIds: ['start-first', 'make-describe', 'make-preview'],
    locale,
    auth: 'session',
    extraQuery: {
      'pocket-create-replay': 'expense-v1',
      'pocket-create-auto-make': 'ask',
    },
    chapterTitles: {
      quiet: locale === 'en' ? 'Quiet create' : '安静创意页',
      ask: locale === 'en' ? 'Ask to start' : '询问是否开始',
      exec: locale === 'en' ? 'Enter execute' : '进入执行',
      manual: locale === 'en' ? 'Manual start' : '手动开始',
      iterate: locale === 'en' ? 'Iterate opener' : '追加改动入口',
    },
    stepMeta: [
      {
        stepId: 'quiet',
        title: locale === 'en' ? 'Not executing' : '尚未执行',
        chapterId: 'quiet',
        articleId: 'start-first',
      },
      {
        stepId: 'ask-bar',
        title: t('studio.createPlan.autoMakeAsk'),
        chapterId: 'ask',
        articleId: 'make-describe',
      },
      {
        stepId: 'accept',
        title: t('studio.createPlan.autoMakeAccept'),
        chapterId: 'exec',
        articleId: 'make-describe',
      },
      {
        stepId: 'manual',
        title: t('studio.createPlan.start'),
        chapterId: 'manual',
        articleId: 'make-describe',
      },
      {
        stepId: 'iterate',
        title: t('studio.createIm.extraNotes'),
        chapterId: 'iterate',
        articleId: 'make-preview',
      },
    ],
    async prepareState(page, _session, ctx) {
      await prepareEmptyCreate(page, locale, ctx, {
        'pocket-create-auto-make': 'ask',
      })
      await setAutoMakePref(page, 'ask')
      return { locale, origin: ctx.origin }
    },
    steps: {
      quiet: defineActions([
        {
          actionId: 'assert-quiet',
          type: 'custom',
          title: locale === 'en' ? 'Not executing' : '尚未执行',
          captureStill: true,
          run: async (page) => {
            await assertExecuting(page, '0')
            await assertNoModeLabels(page)
            const root = foregroundStudio(page)
            const brief = root.locator('[data-testid="create-idea-brief"]')
            await brief.waitFor({ state: 'visible', timeout: 10_000 })
            const ask = root.locator('[data-testid="create-plan-auto-make-ask"]')
            const confirm = root.locator('[data-testid="create-plan-confirm"]')
            if (await ask.isVisible().catch(() => false)) {
              throw new Error('create-work-chrome: ask bar before plan')
            }
            if (await confirm.isVisible().catch(() => false)) {
              throw new Error('create-work-chrome: confirm before plan')
            }
          },
        },
      ]),
      'ask-bar': defineActions([
        {
          actionId: 'make-and-ask',
          type: 'custom',
          title: t('studio.createPlan.autoMakeAsk'),
          captureStill: true,
          run: async (page) => {
            await setAutoMakePref(page, 'ask')
            await makeFromIdeaSpot(page, locale)
            await waitCreatePlanAgentReady(page)
            await assertNoEmptyAppWriteGate(page)
            await waitAskBar(page)
            await assertExecuting(page, '0')
            await assertNoModeLabels(page)
          },
        },
      ]),
      accept: defineActions([
        {
          actionId: 'accept-ask',
          type: 'custom',
          title: t('studio.createPlan.autoMakeAccept'),
          captureStill: true,
          run: async (page) => {
            await ensureCreateFootConfirmOpen(page)
            const remember = createFootConfirmAction(
              page,
              'create-plan-auto-make-ask',
            ).locator('input[type="checkbox"]')
            const checked = await page.evaluate(() => {
              const el = document.querySelector(
                '[data-testid="create-foot-confirm-panel"] [data-testid="create-plan-auto-make-ask"] input[type="checkbox"]',
              )
              return el instanceof HTMLInputElement && el.checked
            })
            if (checked) await remember.click()
            const accept = createFootConfirmAction(
              page,
              'create-plan-auto-make-accept',
            )
            await accept.waitFor({ state: 'visible', timeout: 10_000 })
            await page.waitForFunction(() => {
              const el = document.querySelector(
                '[data-testid="create-foot-confirm-panel"] [data-testid="create-plan-auto-make-accept"]',
              )
              return el instanceof HTMLButtonElement && !el.disabled
            }, null, { timeout: 90_000 })
            await accept.click()
            await page.waitForFunction(
              () => {
                const el = document.querySelector(
                  '[data-testid="create-work-sheet"]',
                )
                return el?.getAttribute('data-create-executing') === '1'
              },
              null,
              { timeout: 20_000 },
            )
            await assertExecuting(page, '1')
            await assertMakeFootMatchesPhase(page)
            await assertNoEmptyAppWriteGate(page)
          },
        },
      ]),
      manual: defineActions([
        {
          actionId: 'manual-confirm',
          type: 'custom',
          title: t('studio.createPlan.start'),
          captureStill: true,
          run: async (page, _session, state) => {
            const stop = t('studio.menu.stop')
            await page.waitForFunction(
              (label) =>
                ![...document.querySelectorAll('button')].some(
                  (el) =>
                    (el.textContent || '').trim() === label &&
                    el.getClientRects().length > 0,
                ),
              stop,
              { timeout: 120_000 },
            )
            await leaveToHomeDock(page, locale, t)
            await openCreateFromHome(page, locale, { origin: state.origin }, {
              'pocket-create-auto-make': 'manual',
            })
            await setAutoMakePref(page, 'manual')
            await makeFromIdeaSpot(page, locale)
            await waitCreatePlanAgentReady(page)
            await assertNoEmptyAppWriteGate(page)
            const confirm = await waitManualConfirm(page)
            await assertExecuting(page, '0')
            await confirm.click()
            await page.waitForFunction(
              () => {
                const el = document.querySelector(
                  '[data-testid="create-work-sheet"]',
                )
                return el?.getAttribute('data-create-executing') === '1'
              },
              null,
              { timeout: 20_000 },
            )
            await assertExecuting(page, '1')
            await assertMakeFootMatchesPhase(page)
          },
        },
      ]),
      iterate: defineActions([
        {
          actionId: 'iterate-opener',
          type: 'custom',
          title: t('studio.createIm.extraNotes'),
          captureStill: true,
          run: async (page) => {
            await waitUsableExpensePreview(page, t, {
              skipStageAssert: true,
            }).catch(() => {})
            await assertExecuting(page, '1')
            const root = foregroundStudio(page)
            const startMaking = root.locator(
              '[data-create-im-action="use_idea"]',
            )
            if (await startMaking.isVisible().catch(() => false)) {
              throw new Error(
                'create-work-chrome: use_idea CTA after execute',
              )
            }
            await assertNoModeLabels(page)
          },
        },
      ]),
    },
    async assert(page) {
      await assertExecuting(page, '1')
      await assertMakeFootMatchesPhase(page)
      await assertNoModeLabels(page)
    },
  }
}

module.exports = {
  createWorkChromeFlow,
}
