// @ts-check
/**
 * Android / mobile acceptance: real long-press → conversation, project chat,
 * create bubble page actions (idea/plan/test/run), and tap-icon run + back.
 */
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const {
  gotoHost,
  openProjectFromChat,
  waitDock,
} = require('../host.js')
const {
  dismissCompanionPageModal,
  leaveToHomeDock,
  prepareEmptyCreate,
} = require('../create-expense/index.js')
const {
  createPageSteps,
  openMakeStep,
  openMakeTab,
} = require('../createTabs.js')

/** @param {'zh-CN' | 'en'} locale */
function tFor(locale) {
  return (key) => hostCopy(locale, key)
}

assertKeyInBothLocales('chrome.chatHold.dragHint')
assertKeyInBothLocales('chrome.dock.holdToTalk')
assertKeyInBothLocales('chrome.dock.project')

/**
 * @param {'zh-CN' | 'en'} locale
 */
function mobileChatAcceptanceFlow(locale) {
  const project = hostCopy(locale, 'chrome.dock.project')
  const holdTitle = locale === 'en' ? 'Hold to open chat' : '长按进入对话'
  const sendTitle = locale === 'en' ? 'Chat list' : '对话列表'
  const projectTitle = locale === 'en' ? 'Open project chat' : '打开项目对话'
  const createTitle =
    locale === 'en' ? 'Create bubble actions' : '创作气泡入口'
  const runTitle = locale === 'en' ? 'Tap icon to run' : '单击图标运行'

  return {
    id: `mobile-chat-acceptance-${locale}`,
    flowId: 'mobile-chat-acceptance',
    title: locale === 'en' ? 'Mobile chat acceptance' : '移动端对话验收',
    articleId: 'mobile-chat-acceptance',
    locale,
    auth: 'session',
    chapterTitles: {
      chat: locale === 'en' ? 'Conversation' : '对话',
      project: locale === 'en' ? 'Project' : '项目',
      create: locale === 'en' ? 'Create' : '创作',
      run: locale === 'en' ? 'Run' : '运行',
    },
    stepMeta: [
      { stepId: 'hold-chat', title: holdTitle, chapterId: 'chat' },
      { stepId: 'send-turn', title: sendTitle, chapterId: 'chat' },
      { stepId: 'open-project', title: projectTitle, chapterId: 'project' },
      { stepId: 'create-bubble', title: createTitle, chapterId: 'create' },
      { stepId: 'tap-run', title: runTitle, chapterId: 'run' },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      return { origin: ctx.origin, locale }
    },
    steps: {
      'hold-chat': defineActions([
        {
          actionId: 'hold-blank-strip',
          type: 'move',
          title: holdTitle,
          captureStill: true,
          run: async (page, session) => {
            const composer = page.getByTestId('root-host-chat-composer')
            await composer.waitFor({ state: 'visible', timeout: 15_000 })
            const box = await composer.boundingBox()
            if (!box) {
              throw new Error('mobile-chat-acceptance: root composer has no box')
            }
            const x = box.x + box.width / 2
            const y = box.y + box.height / 2
            await page.mouse.move(x, y)
            await page.mouse.down()
            const list = () =>
              page
                .locator(
                  '.library-store:not([inert]) [data-guide-target="new-chat"]',
                )
                .filter({ visible: true })
                .first()
            try {
              const pageHit = list()
              await pageHit.waitFor({ state: 'visible', timeout: 8_000 })
              return session.docClick(page, pageHit, {
                click: false,
                label: 'hold-blank-strip',
              })
            } catch (err) {
              await page.mouse.up().catch(() => {})
              throw err
            }
          },
        },
        {
          actionId: 'release-into-chat',
          type: 'custom',
          title: holdTitle,
          run: async (page) => {
            await page.mouse.up()
            await page
              .locator(
                '.library-store:not([inert]) [data-guide-target="new-chat"]',
              )
              .filter({ visible: true })
              .first()
              .waitFor({ state: 'visible', timeout: 15_000 })
          },
        },
      ]),
      'send-turn': defineActions([
        {
          actionId: 'type-and-send',
          type: 'move',
          title: sendTitle,
          captureStill: true,
          run: async (page, session) => {
            if (
              (await page.locator('[data-guide-target="voice-chat"]').count()) >
              0
            ) {
              throw new Error(
                'mobile-chat-acceptance: pinned dictation row is still listed',
              )
            }
            const list = page
              .locator(
                '.library-store:not([inert]) [data-guide-target="new-chat"]',
              )
              .filter({ visible: true })
              .first()
            await list.waitFor({ state: 'visible', timeout: 15_000 })
            return session.docClick(page, list, {
              click: false,
              label: sendTitle,
            })
          },
        },
      ]),
      'open-project': defineActions([
        {
          actionId: 'open-project-chat',
          type: 'move',
          title: project,
          captureStill: true,
          run: async (page, session) => {
            await openProjectFromChat(page)
            const view = page
              .locator('[data-testid="project-view"]')
              .filter({ visible: true })
            await view.waitFor({ state: 'visible', timeout: 15_000 })
            return session.docClick(page, view, {
              click: false,
              label: projectTitle,
            })
          },
        },
      ]),
      'create-bubble': defineActions([
        {
          actionId: 'open-create-sheet',
          type: 'move',
          title: createTitle,
          captureStill: true,
          run: async (page, session, state) => {
            await leaveToHomeDock(page, locale, tFor(locale)).catch(() => {})
            const origin =
              state?.origin ||
              (() => {
                try {
                  return new URL(page.url()).origin
                } catch {
                  return ''
                }
              })()
            if (!origin) {
              throw new Error('mobile-chat-acceptance: missing origin for create')
            }
            await prepareEmptyCreate(page, locale, { origin })
            const sheetRoot = page.locator('.studio-create-sheet').filter({ visible: true }).first()
            await openMakeTab(sheetRoot)
            const actions = createPageSteps(sheetRoot).filter({ visible: true })
            await actions.waitFor({ state: 'visible', timeout: 20_000 })
            // Proactive idea modal may already be open from light-app activate.
            const ideaModal = page.locator(
              '[data-testid="sepzok-companion-page-modal"][data-page-id="light-app-idea"]',
            )
            if (!(await ideaModal.isVisible().catch(() => false))) {
              await openMakeStep(sheetRoot, 'idea')
            }
            await ideaModal.waitFor({ state: 'visible', timeout: 10_000 })
            await page
              .locator('[data-testid="create-idea-page"]')
              .waitFor({ state: 'visible', timeout: 10_000 })
            await dismissCompanionPageModal(page)
            await openMakeStep(sheetRoot, 'plan')
            await page
              .locator(
                '[data-testid="sepzok-companion-page-modal"][data-page-id="light-app-plan"]',
              )
              .waitFor({ state: 'visible', timeout: 10_000 })
            await page
              .locator('[data-testid="create-plan-page"]')
              .waitFor({ state: 'visible', timeout: 10_000 })
            await openMakeTab(sheetRoot)
            const keysAfter = createPageSteps(sheetRoot).filter({ visible: true }).first()
            return session.docClick(page, keysAfter, {
              click: false,
              label: createTitle,
            })
          },
        },
      ]),
      'tap-run': defineActions([
        {
          actionId: 'home-and-run-icon',
          type: 'move',
          title: runTitle,
          captureStill: true,
          run: async (page, session) => {
            await leaveToHomeDock(page, locale, tFor(locale))
            const clicked = await page.evaluate(() => {
              const sel =
                '.in-use-home .app-icon-button, .in-use-home button.app-icon, .apps-icon-grid button, button.apps-icon-hit'
              const el = document.querySelector(sel)
              if (!(el instanceof HTMLElement)) return false
              el.scrollIntoView({ block: 'center', inline: 'nearest' })
              el.click()
              return true
            })
            if (!clicked) {
              throw new Error('mobile-chat-acceptance: home app icon missing')
            }
            await page.waitForTimeout(600)
            await page.evaluate(() => {
              const a = window.__sepzokHostProbe
              const b = window.__zaogetHostProbe
              const go = a?.goHome || b?.goHome
              if (typeof go === 'function') go()
            })
            await waitDock(page, locale)
            return session.docClick(page, page.getByTestId('home-chat-dock'), {
              click: false,
              label: runTitle,
            })
          },
        },
      ]),
    },
    async assert(page) {
      await waitDock(page, locale)
    },
  }
}

module.exports = { mobileChatAcceptanceFlow }
