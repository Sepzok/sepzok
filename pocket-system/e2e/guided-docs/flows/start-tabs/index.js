// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const {
  gotoHost,
  visibleHeading,
  waitDock,
  openHomeChatOptions,
  waitManageSurface,
  waitChatsSurface,
  assertChatsSearchInHead,
  assertChatsComposeInHead,
} = require('../host.js')

const TAB_KEYS = [
  'chrome.chatPage.chats',
  'chrome.tab.library',
  'chrome.tab.discover',
  'chrome.tab.settings',
  'library.apps.done',
  'library.toolbar.new',
  'studio.createIm.lucky',
]
for (const key of TAB_KEYS) assertKeyInBothLocales(key)

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function backToHome(page, locale) {
  await page.evaluate(() => {
    const go = window['__sepzokGoHome']
    if (typeof go === 'function') go()
  })
  await page.waitForTimeout(400)
  await waitDock(page, locale)
}

/**
 * Click guide target via DOM (avoids HostSwipe overlay actionability traps).
 * @param {import('playwright').Page} page
 * @param {string} guide
 */
async function clickGuide(page, guide) {
  const needsOptions =
    guide === 'settings-tab' ||
    guide === 'discover-tab' ||
    guide === 'library-tab'
  if (needsOptions) await openHomeChatOptions(page)
  const ok = await page.evaluate((g) => {
    const nodes = [...document.querySelectorAll(`[data-guide-target="${g}"]`)]
    const el =
      nodes.find((node) => node.getClientRects().length > 0) || nodes[0]
    if (!(el instanceof HTMLElement)) return false
    el.click()
    return true
  }, guide)
  if (!ok) throw new Error(`guide target missing: ${guide}`)
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function startTabsFlow(locale) {
  const library = hostCopy(locale, 'chrome.tab.library')
  const discover = hostCopy(locale, 'chrome.tab.discover')
  const settings = hostCopy(locale, 'chrome.tab.settings')
  const chats = hostCopy(locale, 'chrome.chatPage.chats')
  const lucky = hostCopy(locale, 'studio.createIm.lucky')

  return {
    id: `start-tabs-${locale}`,
    flowId: 'start-tabs',
    title: locale === 'en' ? 'Home chrome' : '首页控件',
    articleId: 'start-tabs',
    locale,
    auth: 'session',
    chapterTitles: { nav: locale === 'en' ? 'Chrome' : '控件' },
    stepMeta: [
      { stepId: 'library', title: library, chapterId: 'nav' },
      { stepId: 'discover', title: discover, chapterId: 'nav' },
      { stepId: 'settings', title: settings, chapterId: 'nav' },
      { stepId: 'home', title: chats, chapterId: 'nav' },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      return {}
    },
    steps: {
      library: defineActions([
        {
          actionId: 'open-manage',
          type: 'act',
          title: library,
          captureStill: true,
          run: async (page) => {
            await clickGuide(page, 'library-tab')
            await waitManageSurface(page, locale)
          },
        },
      ]),
      discover: defineActions([
        {
          actionId: 'open-discover',
          type: 'act',
          title: discover,
          captureStill: true,
          run: async (page) => {
            await backToHome(page, locale)
            await clickGuide(page, 'discover-tab')
            await visibleHeading(page, discover).waitFor({ state: 'visible' })
          },
        },
      ]),
      settings: defineActions([
        {
          actionId: 'open-settings',
          type: 'act',
          title: settings,
          captureStill: true,
          run: async (page) => {
            await backToHome(page, locale)
            await clickGuide(page, 'settings-tab')
            await page
              .locator('.settings-page')
              .filter({ visible: true })
              .first()
              .waitFor({ state: 'visible', timeout: 20_000 })
          },
        },
      ]),
      home: defineActions([
        {
          actionId: 'open-chats',
          type: 'act',
          title: chats,
          captureStill: true,
          run: async (page) => {
            await backToHome(page, locale)
            // host_probe installs on boot idle — wait after chrome round-trips.
            await page.waitForFunction(
              () =>
                typeof window.__sepzokHostProbe?.openChatsSurface ===
                  'function' ||
                typeof window.__zaogetHostProbe?.openChatsSurface === 'function',
              null,
              { timeout: 90_000 },
            )
            const opened = await page.evaluate(() => {
              const probe =
                window.__sepzokHostProbe || window.__zaogetHostProbe
              return probe.openChatsSurface()
            })
            if (!opened?.ok) {
              throw new Error(`open chats failed: ${JSON.stringify(opened)}`)
            }
            await waitChatsSurface(page)
            if (!page.__androidSurface) {
              await page.setViewportSize({ width: 320, height: 844 })
              await assertChatsSearchInHead(page)
              await assertChatsComposeInHead(page)
              await page.setViewportSize({ width: 390, height: 844 })
            }
            const sheet = page.locator('.studio-create-sheet').filter({ visible: true }).first()
            if (!(await sheet.isVisible().catch(() => false))) {
              await page
                .locator('[data-guide-target="new-chat"]')
                .filter({ visible: true })
                .first()
                .click()
            }
            await sheet.waitFor({ state: 'visible', timeout: 20_000 })
            await page
              .locator(
                '[data-testid="create-idea-brief"], [data-testid="create-idea-spot"], .studio-create-sheet-foot textarea',
              )
              .first()
              .waitFor({ state: 'visible', timeout: 15_000 })
            const composer = page
              .locator('.studio-create-sheet-foot .voice-first-composer-box')
              .first()
            if (await composer.isVisible().catch(() => false)) {
              const layout = await composer.evaluate((box) => {
                const input = box.querySelector('textarea')
                const trail = box.querySelector('.voice-first-composer-trail')
                const icons = trail
                  ? [...trail.querySelectorAll('button, .btn')].map((el) =>
                      Math.round(el.getBoundingClientRect().width),
                    )
                  : []
                return {
                  inputWidth: input?.clientWidth ?? 0,
                  inputHeight: input?.clientHeight ?? 0,
                  scrollHeight: input?.scrollHeight ?? 0,
                  icons,
                }
              })
              const iconBtns = layout.icons.filter((w) => w <= 40)
              if (iconBtns.length < 2) {
                throw new Error(`create composer trail icons missing: ${JSON.stringify(layout)}`)
              }
              if (iconBtns.some((w) => w > 34)) {
                throw new Error(`create composer trail icons too wide: ${JSON.stringify(layout)}`)
              }
              if (layout.inputWidth < 168) {
                throw new Error(`create composer field too narrow: ${JSON.stringify(layout)}`)
              }
              if (layout.scrollHeight > layout.inputHeight + 2) {
                throw new Error(`create composer placeholder wrapped: ${JSON.stringify(layout)}`)
              }
            }
            const luckyBtn = page.getByRole('button', { name: lucky, exact: true }).first()
            if (await luckyBtn.isVisible().catch(() => false)) {
              const luckyClass = (await luckyBtn.getAttribute('class')) || ''
              if (!luckyClass.split(/\s+/).includes('btn-primary')) {
                throw new Error(`create lucky should be primary, got class="${luckyClass}"`)
              }
              if (luckyClass.split(/\s+/).includes('is-prompt')) {
                throw new Error(`create lucky still uses dashed prompt chip: ${luckyClass}`)
              }
            }
          },
        },
      ]),
    },
    async assert(page) {
      await backToHome(page, locale)
      await page.locator('.in-use-home, .apps-icon-grid, .pocket-empty').first().waitFor({
        state: 'visible',
      })
    },
  }
}

module.exports = { startTabsFlow }
