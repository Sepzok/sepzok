// @ts-check
/**
 * 轻应用附着：对话列表 → 点开应用 → 灵感页与阶段快捷指令。
 * 录制段内用真实点按进 Studio；seed 只放在 prepare。
 * 坞已无 create；进列表走 openCreateCatalog / openChatsSurface。
 */
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const {
  gotoHost,
  openCreateCatalog,
  waitDock,
  waitChatsSurface,
} = require('../host.js')
const {
  createPageSteps,
  openMakeTab,
  assertCreatePageTabs,
} = require('../createTabs.js')

const KEYS = [
  'chrome.dock.project',
  'library.chats.title',
]
for (const key of KEYS) assertKeyInBothLocales(key)

/**
 * @param {import('playwright').Page} page
 * @returns {Promise<{ id: string; name: string }>}
 */
async function seedLightAppInPrepare(page) {
  await page.waitForFunction(
    () =>
      typeof window.__sepzokHostProbe?.seedPlanArchiveApp === 'function' &&
      typeof window.__sepzokHostProbe?.refreshApps === 'function',
    null,
    { timeout: 30_000 },
  )
  const seeded = await page.evaluate(async () => {
    return window.__sepzokHostProbe.seedPlanArchiveApp()
  })
  if (!seeded?.id) {
    throw new Error(`light-app companion: seed failed ${JSON.stringify(seeded)}`)
  }
  const refreshed = await page.evaluate(async () => {
    return window.__sepzokHostProbe.refreshApps()
  })
  if (!refreshed || refreshed.ok !== true) {
    throw new Error(
      `light-app companion: refreshApps failed ${JSON.stringify(refreshed)}`,
    )
  }
  return seeded
}

/**
 * @param {import('playwright').Page} page
 * @param {string} appId
 */
async function clickSeededChatRow(page, appId) {
  await waitChatsSurface(page)
  const row = page
    .locator(`.library-store:not([inert]) [data-chat-row-id="${appId}"] .host-row-main`)
    .filter({ visible: true })
    .first()
  await row.waitFor({ state: 'visible', timeout: 20_000 })
  await row.click()
  await page
    .locator('[data-testid="sepzok-companion-chrome"]')
    .first()
    .waitFor({ state: 'attached', timeout: 25_000 })
  await page
    .locator('[data-testid="create-page-tabs"]')
    .waitFor({ state: 'visible', timeout: 25_000 })
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function lightAppCompanionFlow(locale) {
  const chatsTitle = hostCopy(locale, 'library.chats.title')
  const openListTitle =
    locale === 'en' ? 'Open light-app list' : '打开轻应用列表'
  const stageTitle =
    locale === 'en' ? 'Stage page + commands' : '阶段页与指令'

  return {
    id: `light-app-companion-${locale}`,
    flowId: 'light-app-companion',
    title: locale === 'en' ? 'Light-app companion' : '轻应用阶段页',
    articleId: 'light-app-companion',
    locale,
    auth: 'session',
    chapterTitles: {
      attach: locale === 'en' ? 'Attachment' : '附着',
    },
    stepMeta: [
      { stepId: 'open-light-app', title: openListTitle, chapterId: 'attach' },
      { stepId: 'companion-stage', title: stageTitle, chapterId: 'attach' },
    ],
    /**
     * @param {import('playwright').Page} page
     * @param {unknown} _session
     * @param {{ origin: string }} ctx
     */
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      const seeded = await seedLightAppInPrepare(page)
      return { seededId: seeded.id, seededName: seeded.name }
    },
    steps: {
      'open-light-app': defineActions([
        {
          actionId: 'open-chats-list',
          type: 'move',
          title: openListTitle,
          captureStill: true,
          /**
           * @param {import('playwright').Page} page
           * @param {{ docClick: Function }} session
           * @param {{ seededId?: string }} state
           */
          run: async (page, session, state) => {
            if (!state?.seededId) {
              throw new Error('light-app companion: prepare did not seed app')
            }
            await openCreateCatalog(page)
            await waitChatsSurface(page)
            const heading = page
              .locator('.library-store:not([inert]) .host-page-title')
              .filter({ visible: true })
              .first()
            await heading.waitFor({ state: 'visible', timeout: 10_000 })
            const titleText = (await heading.innerText()).trim()
            if (titleText !== chatsTitle) {
              throw new Error(
                `light-app entry title want "${chatsTitle}", got "${titleText}"`,
              )
            }
            if (/日常|专用|做应用|编程|创作|对话|Chats/.test(titleText)) {
              throw new Error(`forbidden light-app entry title: ${titleText}`)
            }
            if (
              (await page.locator('[data-guide-target="quick-create"]').count()) >
              0
            ) {
              throw new Error('light-app companion: dock create must stay gone')
            }
            return session.docClick(page, heading, {
              click: false,
              label: openListTitle,
            })
          },
        },
      ]),
      'companion-stage': defineActions([
        {
          actionId: 'stage-chrome',
          type: 'move',
          title: stageTitle,
          captureStill: true,
          /**
           * @param {import('playwright').Page} page
           * @param {{ docClick: Function }} session
           * @param {{ seededId?: string }} state
           */
          run: async (page, session, state) => {
            if (!state?.seededId) {
              throw new Error('light-app companion: prepare did not seed app')
            }
            await clickSeededChatRow(page, state.seededId)
            const sheetRoot = page.locator('.studio-create-sheet').first()
            await assertCreatePageTabs(sheetRoot)
            await openMakeTab(sheetRoot)
            const stepKeys = createPageSteps(sheetRoot)
            await stepKeys.waitFor({ state: 'visible', timeout: 25_000 })
            const keys = [
              'light-app-open-idea',
              'light-app-open-plan',
              'light-app-open-preview',
              'light-app-open-run',
            ]
            for (const id of keys) {
              const btn = page.locator(
                `[data-from-quick-commands="1"] [data-command-id="${id}"]`,
              )
              await btn.first().waitFor({ state: 'visible', timeout: 20_000 })
            }
            if (
              (await page.locator('[data-testid="create-process-dock"]').count()) >
              0
            ) {
              throw new Error('light-app companion: button row under the input')
            }
            const idea = page.locator(
              '[data-from-quick-commands="1"] [data-command-id="light-app-open-idea"]',
            )
            await idea.first().click()
            await page
              .locator('.sepzok-companion-page-modal')
              .first()
              .waitFor({ state: 'visible', timeout: 15_000 })
            return session.docClick(page, stepKeys, {
              click: false,
              label: stageTitle,
            })
          },
        },
      ]),
    },
  }
}

module.exports = {
  lightAppCompanionFlow,
  flows: [lightAppCompanionFlow('zh-CN'), lightAppCompanionFlow('en')],
}
