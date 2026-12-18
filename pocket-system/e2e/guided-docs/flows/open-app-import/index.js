// @ts-check
const fs = require('node:fs')
const path = require('node:path')
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { clickBracket, defineActions } = require('../_util.js')
const { gotoHost, tab, waitDock } = require('../host.js')

assertKeyInBothLocales('chrome.tab.discover')
assertKeyInBothLocales('library.menu.importClipboard')

const PACK_PATH = path.join(
  __dirname,
  '../../../fixtures/open-app-pack.json',
)
const META_PATH = path.join(
  __dirname,
  '../../../fixtures/open-app-pack-meta-only.json',
)

/**
 * @param {'zh-CN' | 'en'} locale
 */
function openAppImportFlow(locale) {
  const discover = hostCopy(locale, 'chrome.tab.discover')
  const importClipboard = hostCopy(locale, 'library.menu.importClipboard')
  const packRaw = fs.readFileSync(PACK_PATH, 'utf8')
  const metaRaw = fs.readFileSync(META_PATH, 'utf8')

  return {
    id: `open-app-import-${locale}`,
    flowId: 'open-app-import',
    title: locale === 'en' ? 'Open App pack import' : 'Open App 包导入',
    articleId: 'open-app-import',
    locale,
    auth: 'session',
    chapterTitles: { discover },
    stepMeta: [
      { stepId: 'open', title: discover, chapterId: 'discover' },
      { stepId: 'import', title: importClipboard, chapterId: 'discover' },
      { stepId: 'open-app', title: 'OAP 验收问候', chapterId: 'discover' },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
      return {}
    },
    steps: {
      open: clickBracket({
        beforeTitle: discover,
        clickTitle: discover,
        afterTitle: importClipboard,
        getTarget: (page) => tab(page, 'discover'),
        getAfterTarget: (page) => page.getByTestId('discover-import-clipboard'),
        afterWait: async (page) => {
          await page
            .getByTestId('discover-import-clipboard')
            .waitFor({ state: 'visible', timeout: 25_000 })
        },
      }),
      import: defineActions([
        {
          actionId: 'clipboard-import-oap',
          title: importClipboard,
          captureStill: true,
          run: async (page) => {
            await page.evaluate(async (text) => {
              await navigator.clipboard.writeText(text)
            }, packRaw)
            const btn = page.getByTestId('discover-import-clipboard')
            await btn.click()
            const deadline = Date.now() + 20_000
            let hit = null
            while (Date.now() < deadline) {
              hit = await page.evaluate(async () => {
                const probe = window.__sepzokHostProbe
                if (!probe?.findAppByPackageKey) return null
                return probe.findAppByPackageKey('oap.e2e.hello')
              })
              if (hit?.id) break
              await page.waitForTimeout(200)
            }
            if (!hit?.id) {
              throw new Error('clipboard import did not install oap.e2e.hello')
            }
            return {}
          },
        },
      ]),
      'open-app': defineActions([
        {
          actionId: 'open-imported-oap',
          title: 'OAP 验收问候',
          captureStill: true,
          run: async (page) => {
            const opened = await page.evaluate(async () => {
              const probe = window.__sepzokHostProbe
              if (!probe?.findAppByPackageKey || !probe.openApp) {
                return { ok: false, error: 'probe_missing' }
              }
              const hit = await probe.findAppByPackageKey('oap.e2e.hello')
              if (!hit?.id) return { ok: false, error: 'not_found' }
              return { ...probe.openApp(hit.id), id: hit.id, name: hit.name }
            })
            if (!opened.ok) {
              throw new Error(`openApp failed: ${opened.error || 'unknown'}`)
            }
            await page.waitForTimeout(500)
            return {}
          },
        },
      ]),
    },
    async assert(page) {
      const result = await page.evaluate(async (meta) => {
        const probe = window.__sepzokHostProbe
        if (!probe?.findAppByPackageKey || !probe.importLightAppPackage) {
          return { hit: null, metaFailOk: true, metaFailError: 'probe_missing' }
        }
        const hit = await probe.findAppByPackageKey('oap.e2e.hello')
        const metaFail = await probe.importLightAppPackage(meta)
        return {
          hit,
          metaFailOk: metaFail.ok,
          metaFailError: metaFail.error || '',
        }
      }, metaRaw)
      if (!result.hit?.id) {
        throw new Error('expected oap.e2e.hello in library after import')
      }
      if (result.metaFailOk) {
        throw new Error('metadata-only OAP pack must not install')
      }
      if (!result.metaFailError) {
        throw new Error('metadata-only OAP pack must return an error')
      }
    },
  }
}

module.exports = { openAppImportFlow }
