// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, tab, waitDock } = require('../host.js')

const KEYS = [
  'settings.hub.personalization',
  'settings.nav.wallpaper',
  'settings.page.wallpaper',
  'settings.wallpaper.preset.softBloom',
  'settings.wallpaper.preset.nightSlate',
  'settings.wallpaper.preset.daylight',
  'settings.wallpaper.preset.landscape',
  'settings.wallpaper.choose',
  'settings.wallpaper.adjust',
  'settings.wallpaper.apply',
  'settings.wallpaper.clear',
]
for (const key of KEYS) assertKeyInBothLocales(key)

/**
 * @param {'zh-CN' | 'en'} locale
 */
function settingsWallpaperFlow(locale) {
  const nav = hostCopy(locale, 'settings.nav.wallpaper')
  const personalization = hostCopy(locale, 'settings.hub.personalization')
  const title = hostCopy(locale, 'settings.page.wallpaper')
  const choose = hostCopy(locale, 'settings.wallpaper.choose')
  const adjust = hostCopy(locale, 'settings.wallpaper.adjust')
  const daylight = hostCopy(locale, 'settings.wallpaper.preset.daylight')
  return {
    id: `settings-wallpaper-${locale}`,
    flowId: 'settings-wallpaper',
    title: locale === 'en' ? 'Wallpaper picker' : '壁纸框选',
    locale,
    auth: 'session',
    chapterTitles: { wallpaper: title },
    stepMeta: [{ stepId: 'page', title, chapterId: 'wallpaper' }],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await tab(page, 'settings').click()
      await page
        .getByText(personalization, { exact: true })
        .filter({ visible: true })
        .first()
        .click()
      await page.getByText(nav, { exact: true }).filter({ visible: true }).first().click()
      await page.getByRole('heading', { name: title, exact: true }).waitFor({
        state: 'visible',
        timeout: 15_000,
      })
      return {}
    },
    steps: {
      page: defineActions([
        {
          actionId: 'genre',
          type: 'custom',
          title: locale === 'en' ? 'Picker chrome' : '选择与预览',
          captureStill: true,
          run: async (page, session) => {
            const preview = page.locator('.wallpaper-preview').filter({ visible: true }).first()
            await preview.waitFor({ state: 'visible' })
            const primary = page.locator('.btn-primary').filter({
              hasText: choose,
              visible: true,
            })
            if ((await primary.count()) !== 1) {
              throw new Error(
                `settings-wallpaper: expected one Choose photo primary, got ${await primary.count()}`,
              )
            }
            if (
              (await page
                .locator('.settings-action-row')
                .filter({ hasText: choose, visible: true })
                .count()) > 0
            ) {
              throw new Error('settings-wallpaper: Choose photo must not be a list row')
            }
            if (
              (await page.getByText(adjust, { exact: true }).filter({ visible: true }).count()) >
              0
            ) {
              throw new Error('settings-wallpaper: Adjust is only for a set photo')
            }
            const thumbs = page.locator('.wallpaper-preset')
            if ((await thumbs.count()) !== 7) {
              throw new Error(
                `settings-wallpaper: expected 7 built-in thumbs, got ${await thumbs.count()}`,
              )
            }
            // Thumbs use blob: URLs (CloudBase serves Content-Disposition:
            // attachment); select by aria-label, not hosted HTTPS src.
            await page.getByRole('button', { name: daylight, exact: true }).click()
            await page
              .locator('.wallpaper-preview-image[src^="blob:"]')
              .waitFor({ state: 'visible', timeout: 8_000 })
            if ((await page.locator('.wallpaper-preset.is-selected').count()) !== 1) {
              throw new Error('settings-wallpaper: exactly one built-in thumb should be selected')
            }
            return session.docClick(page, preview, { click: false, label: 'wallpaper' })
          },
        },
      ]),
    },
    async assert(page) {
      await page.locator('.wallpaper-preview').waitFor({ state: 'visible' })
    },
  }
}

module.exports = { settingsWallpaperFlow }
