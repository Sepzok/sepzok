// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, tab, waitDock } = require('../host.js')

const KEYS = ['settings.nav.voxel', 'settings.nav.voxel.preview']
for (const key of KEYS) assertKeyInBothLocales(key)

/**
 * @param {'zh-CN' | 'en'} locale
 */
function voxelOpenFlow(locale) {
  const title = hostCopy(locale, 'settings.nav.voxel')
  return {
    id: `voxel-open-${locale}`,
    flowId: 'voxel-open',
    title: locale === 'en' ? 'Open Voxel world' : '打开方块世界',
    locale,
    auth: 'session',
    chapterTitles: { voxel: title },
    stepMeta: [{ stepId: 'stage', title, chapterId: 'voxel' }],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await tab(page, 'settings').click()
      const row = page.getByText(title, { exact: true }).filter({ visible: true }).first()
      await row.scrollIntoViewIfNeeded()
      await row.click()
      await page.getByRole('heading', { name: title, exact: true }).waitFor({
        state: 'visible',
        timeout: 20_000,
      })
      return {}
    },
    steps: {
      stage: defineActions([
        {
          actionId: 'island',
          type: 'custom',
          title: locale === 'en' ? 'Empty island' : '空岛',
          captureStill: true,
          run: async (page) => {
            await page.locator('canvas.voxel-canvas').waitFor({ state: 'visible', timeout: 20_000 })
            if ((await page.locator('iframe[title="voxel-overlay"]').count()) > 0) {
              throw new Error('voxel-open: empty world must not inject overlay')
            }
            const body = await page.locator('body').innerText()
            if (/体素|旗舰沙盒/.test(body)) {
              throw new Error('voxel-open: forbidden copy on stage')
            }
            if (locale === 'zh-CN' && /\bVoxel\b/.test(body)) {
              throw new Error('voxel-open: Chinese UI must not show Voxel')
            }
          },
        },
      ]),
    },
    async assert(page) {
      await page.locator('canvas.voxel-canvas').waitFor({ state: 'visible' })
      await page.getByRole('heading', { name: title, exact: true }).waitFor({ state: 'visible' })
    },
  }
}

module.exports = { voxelOpenFlow }
