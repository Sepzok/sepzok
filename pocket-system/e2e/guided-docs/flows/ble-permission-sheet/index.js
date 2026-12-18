// @ts-check
/**
 * BLE connect sheet: open「连接设备」, assert scan lives in one scroll body,
 * opening「发现我」arms Bluetooth itself and surfaces the permission guide.
 */
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, waitDock } = require('../host.js')

assertKeyInBothLocales('chrome.home.connectOther')
assertKeyInBothLocales('chrome.home.discoverTransportBle')
assertKeyInBothLocales('library.permissions.device.bluetooth')

/**
 * Web e2e has no OS bluetooth bridge. Install a short-lived host-permissions
 * pluginCall so tapping「蓝牙」surfaces the real permission-guide Modal.
 * @param {import('playwright').Page} page
 */
async function installBlePermissionPromptStub(page) {
  await page.evaluate(() => {
    const w = /** @type {Window & {
      __sepzokHostBridgeToken?: string
      SepzokAndroid?: { pluginCall?: Function } & Record<string, unknown>
      __e2eBlePermPrev?: { token?: string, android?: unknown }
    }} */ (window)
    if (!w.__e2eBlePermPrev) {
      w.__e2eBlePermPrev = {
        token: w.__sepzokHostBridgeToken,
        android: w.SepzokAndroid,
      }
    }
    w.__sepzokHostBridgeToken = w.__sepzokHostBridgeToken || 'e2e-ble-perm'
    w.__sepzokE2eHostBridge = true
    const prev = w.SepzokAndroid && typeof w.SepzokAndroid === 'object'
      ? { ...w.SepzokAndroid }
      : {}
    const prevCall = typeof prev.pluginCall === 'function' ? prev.pluginCall : null
    w.SepzokAndroid = {
      ...prev,
      pluginCall(token, pluginId, method, body) {
        if (pluginId !== 'host-permissions') {
          return prevCall ? prevCall.call(w.SepzokAndroid, token, pluginId, method, body) : ''
        }
        if (method === 'status') {
          return JSON.stringify({
            ok: true,
            status: 0,
            body: { status: 'prompt' },
          })
        }
        if (method === 'request') {
          queueMicrotask(() => {
            window.dispatchEvent(
              new CustomEvent('sepzok-host-permission', {
                detail: {
                  group: 'bluetooth',
                  granted: false,
                  result: 'prompt',
                },
              }),
            )
          })
          return JSON.stringify({ ok: true, status: 0, body: {} })
        }
        return JSON.stringify({ ok: true, status: 0, body: {} })
      },
    }
  })
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function blePermissionSheetFlow(locale) {
  const connectOther = hostCopy(locale, 'chrome.home.connectOther')
  const bleLabel = hostCopy(locale, 'chrome.home.discoverTransportBle')

  return {
    id: `ble-permission-sheet-${locale}`,
    flowId: 'ble-permission-sheet',
    title: locale === 'en' ? 'BLE connect sheet' : '蓝牙连接面板',
    locale,
    auth: 'session',
    chapterTitles: {
      sheet: locale === 'en' ? 'Connect sheet' : '连接面板',
      ble: locale === 'en' ? 'Bluetooth control' : '蓝牙控件',
    },
    stepMeta: [
      {
        stepId: 'open-connect',
        title: connectOther,
        chapterId: 'sheet',
      },
      {
        stepId: 'scan-in-scroll',
        title: locale === 'en' ? 'Scan inside scroll' : '扫码在滚动区内',
        chapterId: 'sheet',
      },
      {
        stepId: 'ble-enabled',
        title: bleLabel,
        chapterId: 'ble',
      },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await installBlePermissionPromptStub(page)
      return {}
    },
    steps: {
      'open-connect': defineActions([
        {
          actionId: 'open-sheet',
          type: 'custom',
          title: connectOther,
          captureStill: true,
          run: async (page, session) => {
            const connectBtn = page.getByTestId('home-device-connect-other')
            if (!(await connectBtn.isVisible().catch(() => false))) {
              await page.getByTestId('home-device-menu-trigger').click()
              await connectBtn.waitFor({ state: 'visible', timeout: 10_000 })
            }
            await connectBtn.click()
            const sheet = page.getByTestId('linked-device-sheet')
            await sheet.waitFor({ state: 'visible', timeout: 30_000 })
            await page
              .getByTestId('linked-connect-sheet-scroll')
              .waitFor({ state: 'visible', timeout: 10_000 })
            const scanBtn = page.getByTestId('linked-connect-scan')
            await scanBtn.waitFor({ state: 'visible', timeout: 8_000 })
            return session.docClick(page, scanBtn, {
              click: false,
              label: connectOther,
            })
          },
        },
      ]),
      'scan-in-scroll': defineActions([
        {
          actionId: 'assert-scroll-structure',
          type: 'custom',
          title: locale === 'en' ? 'Scan inside scroll' : '扫码在滚动区内',
          captureStill: true,
          run: async (page, session) => {
            const sheet = page.getByTestId('linked-device-sheet')
            await sheet.waitFor({ state: 'visible', timeout: 10_000 })
            const structure = await page.evaluate(() => {
              const root = document.querySelector(
                '[data-testid="linked-device-sheet"]',
              )
              if (!root) return { ok: false, error: 'sheet missing' }
              const scroll = root.querySelector(
                '[data-testid="linked-connect-sheet-scroll"]',
              )
              if (!scroll) return { ok: false, error: 'scroll missing' }
              const scan =
                scroll.querySelector('[data-testid="linked-connect-scan"]') ||
                scroll.querySelector('.mine-connect-scan-card') ||
                scroll.querySelector('.mine-connect-scan-panel')
              const head = root.querySelector('.linked-home-sheet-head')
              const scanPinnedInHead =
                head &&
                (head.querySelector('[data-testid="linked-connect-scan"]') ||
                  head.querySelector('.mine-connect-scan-card'))
              return {
                ok: Boolean(scan) && !scanPinnedInHead,
                hasScanInScroll: Boolean(scan),
                scanPinnedOutside: Boolean(scanPinnedInHead),
              }
            })
            if (!structure.ok) {
              throw new Error(
                `ble-permission-sheet: scan must live in scroll body got=${JSON.stringify(structure)}`,
              )
            }
            const scan = page.getByTestId('linked-connect-scan')
            await scan.waitFor({ state: 'visible', timeout: 8_000 })
            await page.getByTestId('linked-connect-sheet-scroll').evaluate(
              (el) => {
                el.scrollTop = Math.min(el.scrollHeight, el.clientHeight + 80)
              },
            )
            return session.docClick(page, scan, {
              click: false,
              label: locale === 'en' ? 'Scan in scroll' : '滚动区内扫码',
            })
          },
        },
      ]),
      'ble-enabled': defineActions([
        {
          actionId: 'assert-ble-guide',
          type: 'custom',
          title: bleLabel,
          captureStill: true,
          run: async (page, session) => {
            const sheet = page.getByTestId('linked-device-sheet')
            // The connect sheet arms Bluetooth on open and may already raise the
            // permission guide above it; dismiss that modal before leaving the sheet.
            const earlyGuide = page.getByTestId('linked-ble-permission-guide')
            const guideUp = await earlyGuide
              .waitFor({ state: 'visible', timeout: 3_000 })
              .then(() => true)
              .catch(() => false)
            if (guideUp) {
              await page.getByRole('button', { name: locale === 'en' ? 'Close' : '关闭' }).last().click()
              await earlyGuide.waitFor({ state: 'hidden', timeout: 8_000 })
            }
            if (await sheet.isVisible().catch(() => false)) {
              await page.getByTestId('linked-device-sheet-close').click()
              await sheet.waitFor({ state: 'hidden', timeout: 10_000 })
            }
            // There is no transport switch: opening「发现我」arms Bluetooth by itself.
            await installBlePermissionPromptStub(page)
            const discoverBtn = page.getByTestId('home-device-discover-self')
            if (!(await discoverBtn.isVisible().catch(() => false))) {
              await page.getByTestId('home-device-menu-trigger').click()
              await discoverBtn.waitFor({ state: 'visible', timeout: 10_000 })
            }
            await discoverBtn.click()
            await page.getByTestId('linked-discover-self-sheet').waitFor({
              state: 'visible',
              timeout: 15_000,
            })
            if ((await page.getByTestId('linked-discover-transport').count()) > 0) {
              throw new Error(
                'ble-permission-sheet: discover sheet must not carry a transport switch',
              )
            }
            const guide = page.getByTestId('linked-ble-permission-guide')
            await guide.waitFor({ state: 'visible', timeout: 15_000 })
            return session.docClick(page, guide, {
              click: false,
              label: bleLabel,
            })
          },
        },
      ]),
    },
  }
}

module.exports = {
  blePermissionSheetFlow,
  blePermissionSheetZh: blePermissionSheetFlow('zh-CN'),
  blePermissionSheetEn: blePermissionSheetFlow('en'),
}
