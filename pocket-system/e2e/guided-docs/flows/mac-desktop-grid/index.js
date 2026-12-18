// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost } = require('../host.js')

assertKeyInBothLocales('chrome.dock.project')
assertKeyInBothLocales('chrome.tab.discover')
assertKeyInBothLocales('chrome.tab.settings')
assertKeyInBothLocales('chrome.tab.library')
assertKeyInBothLocales('chrome.tab.home')
assertKeyInBothLocales('chrome.desktop.runningApps')

/** Wide desktop for Mac compositor (DEV `?pocket-desktop-grid=1`). */
const DESKTOP_VIEWPORT = Object.freeze({ width: 1440, height: 900 })
/** Square-ish: resolveDockPlacement(auto) → bottom when width/height ≤ 1.55. */
const DESKTOP_VIEWPORT_SQUARE = Object.freeze({ width: 900, height: 900 })

/**
 * @param {'zh-CN' | 'en'} locale
 */
function macDesktopGridFlow(locale) {
  const project = hostCopy(locale, 'chrome.dock.project')
  const discover = hostCopy(locale, 'chrome.tab.discover')
  const settings = hostCopy(locale, 'chrome.tab.settings')
  const manage = hostCopy(locale, 'chrome.tab.library')
  const home = hostCopy(locale, 'chrome.tab.home')
  return {
    id: `mac-desktop-grid-${locale}`,
    flowId: 'mac-desktop-grid',
    title:
      locale === 'en'
        ? 'Mac desktop home popup + run grid'
        : 'Mac 桌面主屏弹窗与轻应用格',
    articleId: 'mac-desktop-grid',
    locale,
    auth: 'session',
    viewport: DESKTOP_VIEWPORT,
    chapterTitles: {
      desktop: locale === 'en' ? 'Desktop' : '桌面',
    },
    stepMeta: [
      {
        stepId: 'stage',
        title:
          locale === 'en' ? 'Home phone launcher popup' : '主屏手机弹窗',
        chapterId: 'desktop',
      },
      {
        stepId: 'dock',
        title: locale === 'en' ? 'Left dock (wide)' : '左侧坞（宽窗）',
        chapterId: 'desktop',
      },
      {
        stepId: 'dock-square',
        title: locale === 'en' ? 'Bottom dock (square)' : '底栏坞（方窗）',
        chapterId: 'desktop',
      },
      {
        stepId: 'open-library',
        title: manage,
        chapterId: 'desktop',
      },
      {
        stepId: 'back-home',
        title: home,
        chapterId: 'desktop',
      },
      {
        stepId: 'open-run',
        title: locale === 'en' ? 'Open light app grid' : '打开轻应用格',
        chapterId: 'desktop',
      },
    ],
    async prepareState(page, _session, ctx) {
      await page.setViewportSize(DESKTOP_VIEWPORT)
      await gotoHost(page, ctx.origin, {
        locale,
        auth: 'session',
        extra: { 'pocket-desktop-grid': '1' },
      })
      await page.locator('[data-testid="mac-desktop"]').waitFor({
        state: 'visible',
        timeout: 30_000,
      })
      await page.locator('[data-testid="mac-desktop-dock"]').waitFor({
        state: 'visible',
        timeout: 15_000,
      })
      await page
        .waitForFunction(
          () => typeof window.__sepzokHostProbe?.seedCatalog === 'function',
          { timeout: 20_000 },
        )
        .catch(() => {})
      await page.evaluate(async () => {
        const probe = window.__sepzokHostProbe
        if (!probe?.measureListApps || typeof probe.seedCatalog !== 'function') return
        const before = await probe.measureListApps()
        if ((before?.n || 0) >= 1) return
        await probe.seedCatalog(1)
      })
      return {}
    },
    steps: {
      stage: defineActions([
        {
          actionId: 'assert-home-phone-launcher',
          type: 'custom',
          title:
            locale === 'en' ? 'Home phone launcher popup' : '主屏手机弹窗',
          captureStill: true,
          run: async (page, session) => {
            // Desktop home grid lives in the Dock phone-popup launcher.
            const desk = page.locator('[data-testid="mac-desktop"]').filter({
              visible: true,
            })
            await desk.waitFor({ state: 'visible', timeout: 15_000 })
            const stage = await desk.getAttribute('data-stage')
            if (stage !== 'run-grid') {
              throw new Error(
                `mac-desktop-grid: expected data-stage=run-grid on home, got ${stage}`,
              )
            }
            if ((await desk.getAttribute('data-home-launcher')) !== '1') {
              throw new Error(
                'mac-desktop-grid: home launcher must be open (data-home-launcher=1)',
              )
            }
            await page
              .locator('[data-testid="mac-desktop-home-launcher-phone"]')
              .waitFor({ state: 'visible', timeout: 15_000 })
            if (
              (await page.locator('[data-testid="mac-desktop-shell"]').count()) >
              0
            ) {
              throw new Error(
                'mac-desktop-grid: home must use phone-popup launcher, not full-page shell',
              )
            }
            return session.docClick(page, desk, {
              click: false,
              label:
                locale === 'en'
                  ? 'Home phone launcher popup'
                  : '主屏手机弹窗',
            })
          },
        },
      ]),
      dock: defineActions([
        {
          actionId: 'dock-launcher-wide',
          type: 'custom',
          title: locale === 'en' ? 'Left dock (wide)' : '左侧坞（宽窗）',
          captureStill: true,
          run: async (page, session) => {
            await page.setViewportSize(DESKTOP_VIEWPORT)
            const desk = page.locator('[data-testid="mac-desktop"]').filter({
              visible: true,
            })
            await desk.waitFor({ state: 'visible' })
            const dock = page.locator('[data-testid="mac-desktop-dock"]')
            await dock.waitFor({ state: 'visible', timeout: 10_000 })
            if ((await dock.locator('.launcher-dock-icon-wrap').count()) < 5) {
              throw new Error('mac-desktop-grid: dock missing glass icons')
            }
            const tabs = [
              'home',
              'project',
              'library',
              'dictation',
              'discover',
              'settings',
            ]
            for (const id of tabs) {
              const n = await dock.locator(`[data-shell-tab="${id}"]`).count()
              if (n !== 1) {
                throw new Error(`mac-desktop-grid: dock missing ${id} (count=${n})`)
              }
            }
            if ((await dock.locator('[data-shell-tab="create"]').count()) > 0) {
              throw new Error('mac-desktop-grid: create dock slot must be gone')
            }
            const placement = await desk.getAttribute('data-dock')
            if (placement !== 'left') {
              throw new Error(
                `mac-desktop-grid: wide window expected left dock, got ${placement}`,
              )
            }
            await dock.getByText(home, { exact: true }).waitFor({ state: 'visible' })
            await dock.getByText(project, { exact: true }).waitFor({ state: 'visible' })
            await dock.getByText(manage, { exact: true }).waitFor({ state: 'visible' })
            await dock.getByText(discover, { exact: true }).waitFor({ state: 'visible' })
            await dock.getByText(settings, { exact: true }).waitFor({ state: 'visible' })
            return session.docClick(page, desk, {
              click: false,
              label: locale === 'en' ? 'Left dock (wide window)' : '左侧坞（宽窗）',
            })
          },
        },
      ]),
      'dock-square': defineActions([
        {
          actionId: 'dock-launcher-square',
          type: 'custom',
          title: locale === 'en' ? 'Bottom dock (square)' : '底栏坞（方窗）',
          captureStill: true,
          run: async (page, session) => {
            await page.setViewportSize(DESKTOP_VIEWPORT_SQUARE)
            const desk = page.locator('[data-testid="mac-desktop"]').filter({
              visible: true,
            })
            await desk.waitFor({ state: 'visible', timeout: 10_000 })
            // Wait for layout to re-resolve placement after resize.
            await page.waitForFunction(
              () => {
                const el = document.querySelector('[data-testid="mac-desktop"]')
                return el?.getAttribute('data-dock') === 'bottom'
              },
              { timeout: 10_000 },
            )
            const placement = await desk.getAttribute('data-dock')
            if (placement !== 'bottom') {
              throw new Error(
                `mac-desktop-grid: square window expected bottom dock, got ${placement}`,
              )
            }
            // Capture while still square (bottom dock). Restore wide in open-library.
            return session.docClick(page, desk, {
              click: false,
              label:
                locale === 'en'
                  ? 'Bottom dock (square window)'
                  : '底栏坞（方窗）',
            })
          },
        },
      ]),
      'open-library': defineActions([
        {
          actionId: 'open-library-shell',
          type: 'click',
          title: manage,
          captureStill: true,
          run: async (page, session) => {
            // Return to wide left-dock layout after square still.
            await page.setViewportSize(DESKTOP_VIEWPORT)
            await page.waitForFunction(
              () => {
                const el = document.querySelector('[data-testid="mac-desktop"]')
                return el?.getAttribute('data-dock') === 'left'
              },
              { timeout: 10_000 },
            )
            const dock = page.locator('[data-testid="mac-desktop-dock"]')
            const btn = dock.locator('[data-shell-tab="library"]')
            await session.docClick(page, btn, {
              label: manage,
            })
            await page
              .locator('[data-testid="mac-desktop"][data-stage="shell"]')
              .waitFor({ state: 'visible', timeout: 15_000 })
            if ((await page.locator('.mac-desktop-grid').count()) > 0) {
              throw new Error('mac-desktop-grid: library must stay full-page shell')
            }
            const count = await page
              .locator('[data-testid="mac-desktop"]')
              .getAttribute('data-slot-count')
            if (Number(count) !== 0) {
              throw new Error(
                `mac-desktop-grid: shell slot-count must be 0, got ${count}`,
              )
            }
            return session.docClick(
              page,
              page.locator('[data-testid="mac-desktop"]'),
              {
                click: false,
                label: manage,
              },
            )
          },
        },
      ]),
      'back-home': defineActions([
        {
          actionId: 'back-home-launcher',
          type: 'click',
          title: home,
          captureStill: true,
          run: async (page, session) => {
            const dock = page.locator('[data-testid="mac-desktop-dock"]')
            const btn = dock.locator('[data-shell-tab="home"]')
            await session.docClick(page, btn, {
              label: home,
            })
            await page
              .locator('[data-testid="mac-desktop-home-launcher-phone"]')
              .waitFor({ state: 'visible', timeout: 15_000 })
            const desk = page.locator('[data-testid="mac-desktop"]')
            if ((await desk.getAttribute('data-home-launcher')) !== '1') {
              throw new Error(
                'mac-desktop-grid: back home must reopen phone launcher',
              )
            }
            return session.docClick(page, desk, {
              click: false,
              label:
                locale === 'en'
                  ? 'Home phone launcher again'
                  : '回到主屏手机弹窗',
            })
          },
        },
      ]),
      'open-run': defineActions([
        {
          actionId: 'open-light-app-grid',
          type: 'custom',
          title: locale === 'en' ? 'Open light app grid' : '打开轻应用格',
          captureStill: true,
          run: async (page, session) => {
            await page
              .waitForFunction(
                () => typeof window.__sepzokHostProbe?.openApp === 'function',
                { timeout: 20_000 },
              )
              .catch(() => {})
            const opened = await page.evaluate(async () => {
              const probe = window.__sepzokHostProbe
              const seedId = 'perf-chat-000'
              if (probe?.openApp && typeof probe.seedCatalog === 'function') {
                await probe.seedCatalog(1)
                const r = probe.openApp(seedId)
                if (r?.ok) return { ok: true, via: 'probe', id: seedId }
              }
              const hit = [
                ...document.querySelectorAll(
                  '[data-testid="mac-desktop-home-launcher-live"] .apps-icon-hit',
                ),
              ].find((node) => {
                const box = node.getBoundingClientRect()
                return (
                  box.width > 8 && box.height > 8 && box.top >= 0 && box.left >= 0
                )
              })
              if (!hit) {
                return {
                  ok: false,
                  error: probe
                    ? 'openApp failed and no icon'
                    : 'no probe and no icon',
                }
              }
              /** @type {HTMLElement} */ (hit).click()
              return { ok: true, via: 'dom' }
            })
            if (!opened?.ok) {
              throw new Error(
                `mac-desktop-grid: open app failed (${opened?.error || 'unknown'})`,
              )
            }
            // Home already uses data-stage=run-grid for the launcher phone;
            // wait until a real run slot appears (slot-count ≥ 1).
            await page.waitForFunction(
              () => {
                const el = document.querySelector('[data-testid="mac-desktop"]')
                return Number(el?.getAttribute('data-slot-count') || 0) >= 1
              },
              { timeout: 20_000 },
            )
            await page
              .locator('[data-testid="mac-desktop"][data-stage="run-grid"]')
              .waitFor({ state: 'visible', timeout: 15_000 })
            await page.locator('.mac-desktop-grid').waitFor({
              state: 'visible',
              timeout: 10_000,
            })
            await page.locator('.mac-desktop-phone').first().waitFor({
              state: 'visible',
              timeout: 10_000,
            })
            const count = await page
              .locator('[data-testid="mac-desktop"]')
              .getAttribute('data-slot-count')
            if (Number(count) < 1) {
              throw new Error(
                `mac-desktop-grid: expected ≥1 run slot, got ${count}`,
              )
            }
            const traffic = page.locator('[data-testid="mac-desktop-traffic-0"]')
            await traffic.waitFor({ state: 'visible', timeout: 5_000 })
            for (const id of [
              'mac-desktop-close-0',
              'mac-desktop-min-0',
              'mac-desktop-zoom-0',
              'mac-desktop-reload-0',
            ]) {
              if ((await page.locator(`[data-testid="${id}"]`).count()) < 1) {
                throw new Error(`mac-desktop-grid: missing window chrome ${id}`)
              }
            }
            if ((await page.locator('[data-testid="run-reload"]').count()) > 0) {
              throw new Error(
                'mac-desktop-grid: overlay refresh must not cover the phone surface',
              )
            }
            const desk = page.locator('[data-testid="mac-desktop"]')
            if ((await desk.getAttribute('data-run-rail')) !== '1') {
              throw new Error('mac-desktop-grid: expected data-run-rail=1')
            }
            const rail = page.locator('[data-testid="mac-desktop-run-rail"]')
            await rail.waitFor({ state: 'visible', timeout: 5_000 })
            if ((await rail.locator('.launcher-dock-icon-wrap').count()) < 1) {
              throw new Error('mac-desktop-grid: run rail missing app icon')
            }
            const railBtn = rail
              .locator('[data-testid^="mac-desktop-run-rail-"]')
              .first()
            await railBtn.waitFor({ state: 'visible', timeout: 5_000 })
            if ((await railBtn.getAttribute('aria-current')) !== 'true') {
              throw new Error(
                'mac-desktop-grid: focused run rail slot must be current',
              )
            }
            return session.docClick(page, desk, {
              click: false,
              label: locale === 'en' ? 'Light app phone grid' : '轻应用手机格',
            })
          },
        },
      ]),
    },
  }
}

module.exports = {
  macDesktopGridFlow,
  DESKTOP_VIEWPORT,
  DESKTOP_VIEWPORT_SQUARE,
}
