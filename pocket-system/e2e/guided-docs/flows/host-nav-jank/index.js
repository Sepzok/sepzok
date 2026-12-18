// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const {
  gotoHost,
  tab,
  waitDock,
  waitManageSurface,
  visibleHeading,
} = require('../host.js')

const KEYS = [
  'chrome.tab.library',
  'chrome.tab.discover',
  'chrome.tab.settings',
  'settings.hub.personalization',
]
for (const key of KEYS) assertKeyInBothLocales(key)

/**
 * @param {import('playwright').Page} page
 * @param {() => Promise<void>} act
 */
async function wallMs(page, act) {
  const t0 = Date.now()
  await act()
  return Date.now() - t0
}

/**
 * @param {import('playwright').Page} page
 * @param {number} ms
 */
async function sampleRafMaxGap(page, ms) {
  return page.evaluate(async (sampleMs) => {
    return await new Promise((resolve) => {
      const gaps = []
      let last = performance.now()
      let samples = 0
      const end = last + sampleMs
      const tick = (now) => {
        samples += 1
        gaps.push(now - last)
        last = now
        if (now < end) requestAnimationFrame(tick)
        else {
          resolve({
            samples,
            maxGap: gaps.length ? Math.max(...gaps) : 0,
          })
        }
      }
      requestAnimationFrame(tick)
    })
  }, ms)
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function hostNavJankFlow(locale) {
  const library = hostCopy(locale, 'chrome.tab.library')
  const discover = hostCopy(locale, 'chrome.tab.discover')
  const settings = hostCopy(locale, 'chrome.tab.settings')
  const personal = hostCopy(locale, 'settings.hub.personalization')

  return {
    id: `host-nav-jank-${locale}`,
    flowId: 'host-nav-jank',
    title: locale === 'en' ? 'Host nav jank' : '宿主页切换流畅',
    locale,
    auth: 'session',
    chapterTitles: { nav: locale === 'en' ? 'Nav' : '切换' },
    stepMeta: [
      { stepId: 'warm', title: locale === 'en' ? 'Warm' : '预热', chapterId: 'nav' },
      { stepId: 'hops', title: locale === 'en' ? 'Hops' : '暖路径', chapterId: 'nav' },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      return {}
    },
    steps: {
      warm: defineActions([
        {
          actionId: 'warm-pages',
          type: 'custom',
          title: locale === 'en' ? 'Cold visit once' : '各进一次',
          run: async (page) => {
            for (const id of ['library', 'discover', 'settings']) {
              await tab(page, id).click()
              if (id === 'library') await waitManageSurface(page, locale)
              else if (id === 'discover') {
                await visibleHeading(page, discover).waitFor({ state: 'visible' })
              } else {
                await page
                  .locator('.settings-page')
                  .filter({ visible: true })
                  .first()
                  .waitFor({ state: 'visible' })
              }
              await page.evaluate(() => {
                const go = window['__sepzokGoHome']
                if (typeof go === 'function') go()
              })
              await waitDock(page, locale)
            }
          },
        },
      ]),
      hops: defineActions([
        {
          actionId: 'warm-enter-leave',
          type: 'custom',
          title: locale === 'en' ? 'Warm enter/leave' : '暖路径进出',
          run: async (page) => {
            for (const id of ['library', 'discover', 'settings']) {
              const ms = await wallMs(page, async () => {
                const rafP = sampleRafMaxGap(page, 400)
                await tab(page, id).click()
                if (id === 'library') await waitManageSurface(page, locale)
                else if (id === 'discover') {
                  await visibleHeading(page, discover).waitFor({
                    state: 'visible',
                    timeout: 5000,
                  })
                } else {
                  await page
                    .locator('.settings-page')
                    .filter({ visible: true })
                    .first()
                    .waitFor({ state: 'visible', timeout: 5000 })
                }
                const raf = await rafP
                if (raf.maxGap > 400) {
                  throw new Error(
                    `host-nav-jank: ${id} enter rafMaxGap ${Math.round(raf.maxGap)}`,
                  )
                }
              })
              // Web wall clock is noisier than install-app pagePerf; keep raf
              // budget at 400ms and allow a small wall-clock cushion.
              if (ms > 500) {
                throw new Error(`host-nav-jank: ${id} enter ${ms}ms > 500`)
              }
              await page.evaluate(() => {
                const go = window['__sepzokGoHome']
                if (typeof go === 'function') go()
              })
              await waitDock(page, locale)
            }
          },
        },
        {
          actionId: 'settings-subpage',
          type: 'custom',
          title: personal,
          run: async (page) => {
            await tab(page, 'settings').click()
            await page
              .locator('.settings-page')
              .filter({ visible: true })
              .first()
              .waitFor({ state: 'visible' })
            let emptied = false
            await page.evaluate(() => {
              const root = document.querySelector('.settings-page')
              if (!root) return
              const obs = new MutationObserver(() => {
                const body = document.querySelector(
                  '.settings-subpage-body, .settings-page-immersed .settings-subpage',
                )
                if (body && body.childElementCount === 0) {
                  window['__hostNavJankBodyEmpty'] = true
                }
              })
              obs.observe(root, { childList: true, subtree: true })
              window['__hostNavJankBodyObs'] = obs
            })
            const ms = await wallMs(page, async () => {
              const rafP = sampleRafMaxGap(page, 400)
              const clicked = await page.evaluate((label) => {
                const row = Array.from(
                  document.querySelectorAll(
                    '.settings-page button, .settings-page .settings-nav-row, .settings-page [role="button"]',
                  ),
                ).find((el) => {
                  const t = (el.textContent || '').trim()
                  return t.includes(label) || t.toLowerCase().includes('personal')
                })
                if (!row) return false
                row.click()
                return true
              }, personal)
              if (!clicked) throw new Error('host-nav-jank: no settings nav row')
              await page
                .locator('.settings-page-immersed, .settings-subpage-title, .settings-subpage')
                .first()
                .waitFor({ state: 'visible', timeout: 5000 })
              const raf = await rafP
              if (raf.maxGap > 400) {
                throw new Error(
                  `host-nav-jank: settings subpage rafMaxGap ${Math.round(raf.maxGap)}`,
                )
              }
            })
            emptied = await page.evaluate(() => {
              const obs = window['__hostNavJankBodyObs']
              if (obs && typeof obs.disconnect === 'function') obs.disconnect()
              const v = Boolean(window['__hostNavJankBodyEmpty'])
              delete window['__hostNavJankBodyEmpty']
              delete window['__hostNavJankBodyObs']
              return v
            })
            if (emptied) {
              throw new Error('host-nav-jank: settings subpage body emptied')
            }
            if (ms > 500) {
              throw new Error(`host-nav-jank: settings subpage ${ms}ms > 500`)
            }
          },
        },
        {
          actionId: 'assert-keep-mount',
          type: 'custom',
          title: locale === 'en' ? 'Keep-mounted' : '常驻',
          run: async (page) => {
            // Leave settings subpage first (immersed chrome blocks dock tabs).
            await page.evaluate(() => {
              const go = window['__sepzokGoHome']
              if (typeof go === 'function') go()
            })
            await waitDock(page, locale)
            await tab(page, 'discover').click()
            await visibleHeading(page, discover).waitFor({
              state: 'visible',
              timeout: 15_000,
            })
            await page.evaluate(() => {
              const go = window['__sepzokGoHome']
              if (typeof go === 'function') go()
            })
            await waitDock(page, locale)
            const snap = await page.evaluate(() => {
              const parked = document.querySelector(
                '.host-launcher-app[aria-hidden="true"]',
              )
              const dock = document.querySelector(
                '[data-guide-target="dock-project"], [data-testid="home-chat-dock"]',
              )
              const slot = dock?.closest('.bottom-tab-bar-slot, .home-chat-dock')
              return {
                libraryParked: Boolean(parked),
                dockInDom: Boolean(dock),
                slotHidden: Boolean(slot instanceof HTMLElement && slot.hidden),
              }
            })
            if (!snap.libraryParked) {
              throw new Error('host-nav-jank: visited launcher not keep-mounted')
            }
            if (!snap.dockInDom) {
              throw new Error('host-nav-jank: dock not kept mounted')
            }
            if (snap.slotHidden) {
              throw new Error('host-nav-jank: dock should be visible on home')
            }
          },
        },
      ]),
    },
  }
}

module.exports = { hostNavJankFlow }
