// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions, frameOnly } = require('../_util.js')
const { gotoHost, tab, waitDock } = require('../host.js')

assertKeyInBothLocales('chrome.tab.home')
assertKeyInBothLocales('chrome.dock.project')
assertKeyInBothLocales('chrome.home.search')
assertKeyInBothLocales('chrome.home.scan')
assertKeyInBothLocales('chrome.home.searchAria')
assertKeyInBothLocales('chrome.home.browseToolsAria')
assertKeyInBothLocales('chrome.media.scan.title')
assertKeyInBothLocales('chrome.media.scan.close')
assertKeyInBothLocales('library.apps.open')
assertKeyInBothLocales('chrome.home.favoriteAdd')
assertKeyInBothLocales('chrome.home.favoriteRemove')

/**
 * @param {'zh-CN' | 'en'} locale
 */
function homeInuseFlow(locale) {
  const home = hostCopy(locale, 'chrome.tab.home')
  const searchAria = hostCopy(locale, 'chrome.home.searchAria')
  const scanTitle = hostCopy(locale, 'chrome.media.scan.title')
  const scanClose = hostCopy(locale, 'chrome.media.scan.close')
  const openLabel = hostCopy(locale, 'library.apps.open')
  const favoriteAdd = hostCopy(locale, 'chrome.home.favoriteAdd')
  const favoriteRemove = hostCopy(locale, 'chrome.home.favoriteRemove')
  const menuTitle = locale === 'en' ? 'App menu' : '应用菜单'
  return {
    id: `home-inuse-${locale}`,
    flowId: 'home-inuse',
    title: locale === 'en' ? 'Home grid' : '主屏宫格',
    articleId: 'home-inuse',
    locale,
    auth: 'session',
    chapterTitles: { home: locale === 'en' ? 'Home' : '首页' },
    stepMeta: [
      { stepId: 'open-home', title: home, chapterId: 'home' },
      { stepId: 'widgets', title: home, chapterId: 'home' },
      { stepId: 'menu', title: menuTitle, chapterId: 'home' },
      { stepId: 'search', title: searchAria, chapterId: 'home' },
      { stepId: 'scan', title: scanTitle, chapterId: 'home' },
      { stepId: 'page-label', title: locale === 'en' ? 'Page label' : '滑动页签', chapterId: 'home' },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await page
        .waitForFunction(
          () => typeof window.__sepzokHostProbe?.seedCatalog === 'function',
          { timeout: 20_000 },
        )
        .catch(() => {})
      await page.evaluate(async () => {
        const probe = window.__sepzokHostProbe
        if (!probe?.measureListApps || typeof probe.seedCatalog !== 'function') {
          return
        }
        const before = await probe.measureListApps()
        if ((before?.n || 0) >= 1) return
        await probe.seedCatalog(1)
      })
      return {}
    },
    steps: {
      'open-home': frameOnly({
        title: home,
        getTarget: (page) =>
          page.locator('.in-use-home, .apps-icon-grid, .pocket-empty').filter({ visible: true }).first(),
      }),
      widgets: frameOnly({
        title: home,
        getTarget: (page) =>
          page
            .locator('[data-testid="home-chat-dock"], .launcher-dock')
            .filter({ visible: true })
            .first(),
      }),
      menu: defineActions([
        {
          // Soft-copyright: home long-press / context menu (打开、加入收藏…).
          actionId: 'sheet',
          type: 'move',
          title: menuTitle,
          captureStill: true,
          run: async (page, session) => {
            // Phone home long-press is hold-to-talk. Manage mode opens the full sheet on tap.
            await page.getByTestId('home-chat-dock-options').click()
            await page.getByTestId('home-chat-dock-manage').click()
            await page
              .getByTestId('home-manage-done')
              .waitFor({ state: 'visible', timeout: 8_000 })
            const editLayout = await page.evaluate(() => {
              const done = document.querySelector('[data-testid="home-manage-done"]')
              const icon = [...document.querySelectorAll(
                '.in-use-home.is-home-manage .apps-icon-badge-wrap',
              )].find((node) => {
                const r = node.getBoundingClientRect()
                return r.width > 8 && r.left >= 0 && r.right <= window.innerWidth
              })
              const more = document.querySelector(
                '.in-use-home.is-home-manage .apps-icon-more',
              )
              if (!(done instanceof HTMLElement) || !(icon instanceof HTMLElement)) {
                return { ok: false, reason: 'missing' }
              }
              const d = done.getBoundingClientRect()
              const i = icon.getBoundingClientRect()
              const overlaps =
                d.bottom > i.top + 1 &&
                d.top < i.bottom - 1 &&
                d.right > i.left + 1 &&
                d.left < i.right - 1
              return {
                ok: !overlaps && !more && d.bottom <= i.top + 1,
                overlaps,
                more: Boolean(more),
                doneBottom: Math.round(d.bottom),
                iconTop: Math.round(i.top),
              }
            })
            if (!editLayout.ok) {
              throw new Error(
                `home-inuse: edit row overlaps the icon grid ${JSON.stringify(editLayout)}`,
              )
            }
            const clicked = await page.evaluate(() => {
              const hits = [
                ...document.querySelectorAll(
                  '.in-use-home.is-home-manage .apps-icon-hit',
                ),
              ]
              const vw = window.innerWidth
              const vh = window.innerHeight
              const el = hits.find((node) => {
                const r = node.getBoundingClientRect()
                return (
                  r.width > 8 &&
                  r.height > 8 &&
                  r.left >= 0 &&
                  r.top >= 0 &&
                  r.right <= vw &&
                  r.bottom <= vh
                )
              })
              if (!(el instanceof HTMLElement)) return false
              el.click()
              return true
            })
            if (!clicked) {
              throw new Error('home-inuse: no on-screen home app icon for menu')
            }
            const sheet = page.locator('.action-sheet').filter({ visible: true }).first()
            await sheet.waitFor({ state: 'visible', timeout: 8_000 })
            await sheet
              .getByText(openLabel, { exact: true })
              .filter({ visible: true })
              .first()
              .waitFor({ state: 'visible', timeout: 8_000 })
            // element.click() does not release the pointer, so the sheet stays locked
            // and the icon grid receives the next press.
            await page.evaluate(() => {
              window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
              window.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }))
            })
            await sheet
              .locator('[data-submenu="organize"]')
              .filter({ visible: true })
              .first()
              .click()
            const fav = page
              .locator('.action-sheet')
              .filter({ visible: true })
              .first()
              .getByText(favoriteAdd, { exact: true })
              .or(
                page
                  .locator('.action-sheet')
                  .getByText(favoriteRemove, { exact: true }),
              )
              .filter({ visible: true })
              .first()
            await fav.waitFor({ state: 'visible', timeout: 8_000 })
            return session.docClick(page, sheet, {
              click: false,
              label: '应用菜单',
            })
          },
        },
        {
          actionId: 'dismiss',
          type: 'custom',
          title: locale === 'en' ? 'Close menu' : '关闭菜单',
          run: async (page) => {
            // Synthetic contextmenu leaves lockUntilPointerUp; unlock then close.
            // Do not Playwright-click .action-sheet-cancel while locked — pager
            // chrome under the sheet intercepts (pointer-events: none on sheet).
            await page.evaluate(() => {
              window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
              window.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }))
            })
            await page.keyboard.press('Escape')
            const open = page.locator('.action-sheet').filter({ visible: true })
            if (await open.count()) {
              await page.evaluate(() => {
                const backdrop = document.querySelector('.action-sheet-backdrop')
                if (!backdrop) return
                backdrop.classList.remove('is-pointer-locked')
                const cancel = backdrop.querySelector('.action-sheet-cancel')
                if (cancel instanceof HTMLElement) {
                  cancel.click()
                  return
                }
                backdrop.dispatchEvent(new MouseEvent('click', { bubbles: true }))
              })
            }
            await page
              .locator('.action-sheet')
              .waitFor({ state: 'hidden', timeout: 8_000 })
          },
        },
      ]),
      search: defineActions([
        {
          actionId: 'open',
          type: 'move',
          title: searchAria,
          captureStill: true,
          run: async (page, session) => {
            const done = page
              .getByTestId('home-manage-done')
              .or(page.getByTestId('library-apps-done'))
            if (await done.first().isVisible().catch(() => false)) {
              await done.first().click()
            }
            const btn = page
              .getByRole('button', { name: searchAria, exact: true })
              .filter({ visible: true })
              .first()
            await btn.waitFor({ state: 'visible', timeout: 15_000 })
            await btn.click()
            const input = page
              .getByTestId('home-chat-dock-search-input')
              .or(
                page.locator(
                  '.home-pager-chrome-search-input, .launcher-home-search-input',
                ),
              )
              .filter({ visible: true })
              .first()
            await input.waitFor({ state: 'visible', timeout: 10_000 })
            return session.docClick(page, input, {
              click: false,
              label: '搜索框',
            })
          },
        },
        {
          actionId: 'close',
          type: 'custom',
          title: locale === 'en' ? 'Close search' : '关闭搜索',
          run: async (page) => {
            const close = page
              .getByTestId('home-chat-dock-search-cancel')
              .or(page.getByRole('button', { name: searchAria, exact: true }))
              .filter({ visible: true })
              .first()
            await close.click()
          },
        },
      ]),
      scan: defineActions([
        {
          actionId: 'open',
          type: 'move',
          title: scanTitle,
          captureStill: true,
          run: async (page, session) => {
            const scanBtn = page
              .locator('.home-pager-chrome-scan, .launcher-home-search-scan')
              .or(page.getByTestId('home-chat-dock-scan'))
              .filter({ visible: true })
              .first()
            if ((await scanBtn.count()) === 0) {
              const options = page.getByTestId('home-chat-dock-options')
              if (await options.isVisible().catch(() => false)) {
                await options.click()
              }
            }
            const scanTarget = page
              .locator('.home-pager-chrome-scan, .launcher-home-search-scan')
              .or(page.getByTestId('home-chat-dock-scan'))
              .filter({ visible: true })
              .first()
            await scanTarget.waitFor({ state: 'visible', timeout: 15_000 })
            await scanTarget.click()
            const dialog = page
              .getByRole('dialog')
              .filter({ hasText: scanTitle })
              .or(page.locator('[role="dialog"]').filter({ hasText: scanTitle }))
              .filter({ visible: true })
              .first()
            await dialog.waitFor({ state: 'visible', timeout: 15_000 })
            return session.docClick(page, dialog, {
              click: false,
              label: '扫码框',
            })
          },
        },
        {
          actionId: 'close',
          type: 'custom',
          title: scanClose,
          run: async (page) => {
            const close = page.getByRole('button', { name: scanClose, exact: true }).filter({
              visible: true,
            })
            if (await close.count()) {
              await close.first().click()
              return
            }
            await page.keyboard.press('Escape')
          },
        },
      ]),
      'page-label': defineActions([
        {
          actionId: 'swipe',
          type: 'move',
          title: locale === 'en' ? 'Page label' : '滑动页签',
          captureStill: true,
          run: async (page, session) => {
            await page.locator('.apps-screen-pager').filter({ visible: true }).first().waitFor({
              state: 'visible',
              timeout: 15_000,
            })
            const dots = page
              .locator('.home-pager-chrome-dots .apps-screen-dot')
              .filter({ visible: true })
            const dotCount = await dots.count()
            if (dotCount < 2) {
              throw new Error(`home-inuse: need ≥2 home pages for page label, got ${dotCount}`)
            }
            const selectedIndex = await page
              .locator('.home-pager-chrome-dots .apps-screen-dot[aria-selected="true"]')
              .filter({ visible: true })
              .first()
              .evaluate((el) => {
                const list = el.parentElement
                if (!list) return 0
                return [...list.querySelectorAll('.apps-screen-dot')].indexOf(el)
              })
            const jumpIndex = selectedIndex === 0 ? 1 : 0
            await dots.nth(jumpIndex).click()
            const label = page.locator('.host-home-info-page-label').filter({ visible: true })
            await label.first().waitFor({ state: 'visible', timeout: 5_000 })
            const text = ((await label.first().innerText()) || '').trim()
            // Category "名称/n" or chrono "n/total" — never the tip strip.
            if (!/\d/.test(text) || text.includes('提示')) {
              throw new Error(`home-inuse: expected page label text, got ${JSON.stringify(text)}`)
            }
            const tipVisible = await page
              .locator('.host-home-info-tip')
              .filter({ visible: true })
              .count()
            if (tipVisible > 0) {
              throw new Error(`home-inuse: tip still visible while page label is ${JSON.stringify(text)}`)
            }
            // Linger is ~2.4s; brief hold so the still clearly shows the label.
            await page.waitForTimeout(900)
            const textAgain = ((await label.first().innerText()) || '').trim()
            if (textAgain !== text) {
              throw new Error(
                `home-inuse: page label changed before capture: ${JSON.stringify(text)} → ${JSON.stringify(textAgain)}`,
              )
            }
            return session.docClick(page, label.first(), {
              click: false,
              label: '滑动页签',
            })
          },
        },
      ]),
    },
    async assert(page) {
      await waitDock(page, locale)
      const grid = page.locator('.in-use-home, .apps-icon-grid, .pocket-empty')
      if ((await grid.count()) < 1) {
        throw new Error('home-inuse: expected launcher home grid')
      }
      if (page.__androidSurface) {
        const homePage = page.locator('.in-use-home.host-page').filter({ visible: true }).first()
        const pagePadBottom = await homePage.evaluate((el) =>
          Number.parseFloat(getComputedStyle(el).paddingBottom),
        )
        if (!(pagePadBottom >= 0) || pagePadBottom > 16) {
          throw new Error(
            `home-inuse: host-page padding-bottom ${pagePadBottom}px still reserves the dock`,
          )
        }
        return
      }
      const tools = page
        .locator('.home-pager-chrome-cluster, [data-testid="home-chat-dock"]')
        .filter({ visible: true })
      if ((await tools.count()) < 1) {
        throw new Error('home-inuse: expected home pager tools')
      }
    },
  }
}

module.exports = { homeInuseFlow }
