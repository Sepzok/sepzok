// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { clickBracket } = require('../_util.js')
const { byName, foregroundStudio } = require('../host.js')
const { assertCatalogIconSet } = require('../create-action-pair/index.js')
const {
  openCreateFromHome,
  typeCreateComposer,
  assertUserTurn,
  openCreateLookPreview,
  revealCreateTranscript,
  confirmCreatePlanStart,
} = require('../create-expense/index.js')
const { openMakeTab } = require('../createTabs.js')

const BRIEF_PROMPT = '做一个宫殿小岛的方块世界，能走上去看风景'

const FLOW_KEYS = [
  'studio.action.send',
  'studio.createPlan.start',
  'studio.createIm.preview',
  'studio.composer.placeholder.online',
  'studio.composer.placeholder.offline',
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
async function waitAgentIdle(page) {
  await page.waitForFunction(
    () => {
      const transcript = document.querySelector('.studio-im-transcript')
      return transcript?.getAttribute('aria-busy') !== 'true'
    },
    null,
    { timeout: 45_000 },
  )
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function openVoxelPreviewWindow(page, locale) {
  const t = copy(locale)
  // Preview pane is hidden on plan/process pages; open the preview peer first.
  await openCreateLookPreview(page, t)
  await page.waitForFunction(
    () => {
      const studio = document.querySelector(
        '.studio-session-host[data-park-mode="foreground"] .studio',
      )
      if (!studio) return false
      const float = studio.querySelector('.preview-float.is-create-stage')
      if (!float || float.hasAttribute('hidden')) return false
      const screen = float.querySelector('.preview-float-screen')
      if (!(screen instanceof HTMLElement)) return false
      const screenStyle = getComputedStyle(screen)
      if (screenStyle.visibility === 'hidden' || screenStyle.display === 'none') {
        return false
      }
      return Boolean(screen.querySelector('canvas.voxel-canvas'))
    },
    null,
    { timeout: 60_000 },
  )
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function waitVoxelIslandPreview(page, locale) {
  await waitAgentIdle(page)
  await openVoxelPreviewWindow(page, locale)
  const root = foregroundStudio(page)
  await page.waitForFunction(
    () => {
      const studio = document.querySelector(
        '.studio-session-host[data-park-mode="foreground"] .studio',
      )
      if (!studio) return false
      const float = studio.querySelector('.preview-float.is-create-stage')
      if (
        !float ||
        float.hasAttribute('hidden') ||
        float.classList.contains('is-origin-motion')
      ) {
        return false
      }
      const screen = float.querySelector('.preview-float-screen')
      if (!(screen instanceof HTMLElement)) return false
      const screenStyle = getComputedStyle(screen)
      if (screenStyle.visibility === 'hidden' || screenStyle.display === 'none') {
        return false
      }
      return Boolean(screen.querySelector('canvas.voxel-canvas'))
    },
    null,
    { timeout: 60_000 },
  )
  await page.waitForFunction(
    () => {
      const studio = document.querySelector(
        '.studio-session-host[data-park-mode="foreground"] .studio',
      )
      if (!studio) return false
      const float = studio.querySelector('.preview-float.is-create-stage')
      if (
        !float ||
        float.hasAttribute('hidden') ||
        float.classList.contains('is-origin-motion')
      ) {
        return false
      }
      const screen = float.querySelector('.preview-float-screen')
      if (!(screen instanceof HTMLElement)) return false
      const screenStyle = getComputedStyle(screen)
      if (screenStyle.visibility === 'hidden' || screenStyle.display === 'none') {
        return false
      }
      return Boolean(screen.querySelector('iframe[title="voxel-overlay"]'))
    },
    null,
    { timeout: 60_000 },
  )
  const overlay = root
    .locator('.preview-float.is-create-stage')
    .frameLocator('iframe[title="voxel-overlay"]')
  await overlay.locator('#island-hud').filter({ hasText: '宫殿小岛' }).waitFor({
    state: 'attached',
    timeout: 60_000,
  })
  if (await root.locator('.voxel-top').count()) {
    throw new Error('create-voxel: settings chrome leaked into create')
  }
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function assertVoxelCreateChrome(page, locale) {
  const t = copy(locale)
  const root = foregroundStudio(page)
  await page.waitForFunction(
    () => {
      const pane = document.querySelector('[data-testid="create-preview-pane"]')
      return pane instanceof HTMLElement && !pane.hidden
    },
    null,
    { timeout: 45_000 },
  )
  const start = hostCopy(locale, 'studio.createPlan.start')
  const startBtn = root.getByRole('button', { name: start, exact: true })
  if (await startBtn.count()) {
    throw new Error(`create-voxel: must not show ${start}`)
  }
  // Preview page hides the composer until「额外说明」; reveal for placeholder check.
  const reveal = root.locator('[data-testid="create-composer-reveal"]')
  if (await reveal.isVisible().catch(() => false)) {
    await reveal.click()
  }
  const box = root.locator('.studio-create-sheet-foot textarea').first()
  if ((await box.count()) === 0) return
  const placeholder = await box.getAttribute('placeholder')
  const online = t('studio.composer.placeholder.online')
  const offline = t('studio.composer.placeholder.offline')
  if (placeholder !== online && placeholder !== offline) {
    throw new Error(
      `create-voxel: placeholder is "${placeholder}", want "${online}" or "${offline}"`,
    )
  }
  if (await root.locator('[data-testid="create-look-primary"]').count()) {
    throw new Error('create-voxel: look preview control leaked onto the work stage')
  }
  if (await root.locator('[data-testid="create-surface-switch"]').count()) {
    throw new Error('create-voxel: surface tabs leaked onto the work stage')
  }
  const body = await root.evaluate((el) => el.textContent || '')
  if (/three\.min\.js|Three\.js/.test(body)) {
    throw new Error('create-voxel: Three.js leaked into Studio chrome')
  }
  await assertCatalogIconSet(page, 'create-voxel')
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 * @param {{ origin: string }} ctx
 */
async function prepareVoxelCreate(page, locale, ctx) {
  await openCreateFromHome(page, locale, ctx, { 'pocket-create-replay': 'voxel-v1' })
  await typeCreateComposer(page, BRIEF_PROMPT, locale)
  return { locale }
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function createVoxelFlow(locale) {
  const t = copy(locale)
  const start = t('chrome.createGuide.brief.start')

  return {
    id: `create-voxel-${locale}`,
    flowId: 'create-voxel',
    title: locale === 'en' ? 'Create voxel island e2e' : '创建：方块世界',
    articleIds: ['start-first', 'make-describe', 'make-preview'],
    locale,
    auth: 'session',
    extraQuery: { 'pocket-create-replay': 'voxel-v1' },
    chapterTitles: {
      start: locale === 'en' ? 'Start making' : '写出要做的事',
      preview: locale === 'en' ? 'Preview' : '预览',
    },
    stepMeta: [
      {
        stepId: 'send-brief',
        title: start,
        chapterId: 'start',
        articleId: 'start-first',
        description: BRIEF_PROMPT,
      },
    ],
    async prepareState(page, _session, ctx) {
      return prepareVoxelCreate(page, locale, ctx)
    },
    steps: {
      'send-brief': clickBracket({
        beforeTitle: start,
        clickTitle: start,
        afterTitle: '宫殿小岛',
        getTarget: (page) =>
          byName(page, start).or(byName(page, t('studio.action.send'))),
        getAfterTarget: (page) =>
          foregroundStudio(page).locator('[data-testid="create-preview-pane"]'),
        afterWait: async (page) => {
          await confirmCreatePlanStart(page, t, { skipExpensePlanAssert: true })
          // Voxel replay often starts making before plan foot mounts; wait for
          // stage occupancy before asserting chrome.
          await page.waitForFunction(
            () => {
              const fg = document.querySelector(
                '.studio-session-host[data-park-mode="foreground"]',
              )
              const pane = fg?.querySelector('[data-testid="create-preview-pane"]')
              if (pane instanceof HTMLElement && !pane.hidden) return true
              return Boolean(fg?.querySelector('canvas.voxel-canvas'))
            },
            null,
            { timeout: 120_000 },
          )
          await waitAgentIdle(page)
          await revealCreateTranscript(page, t('studio.createIm.preview'))
          await assertUserTurn(page, BRIEF_PROMPT, 'send voxel brief')
          await waitVoxelIslandPreview(page, locale)
          await assertVoxelCreateChrome(page, locale)
        },
      }),
    },
    async assert(page) {
      await waitVoxelIslandPreview(page, locale)
      await assertVoxelCreateChrome(page, locale)
      const root = foregroundStudio(page)
      await openMakeTab(root)
      const runKeys = page.locator('[data-testid="create-open-run"]:not([disabled])')
      if ((await runKeys.count()) > 0) {
        const overlay = root
          .locator('.preview-float-screen')
          .frameLocator('iframe[title="voxel-overlay"]')
        const hud = await overlay.locator('#island-hud').innerText()
        if (!hud.includes('宫殿小岛')) {
          throw new Error('create-voxel: 运行 on empty island')
        }
      }
    },
  }
}

module.exports = { createVoxelFlow, BRIEF_PROMPT }
