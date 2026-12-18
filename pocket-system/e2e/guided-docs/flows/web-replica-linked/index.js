// @ts-check
/**
 * Web replica owner (Vite /__sepzok_replica): Linked success + failure visible.
 * Success needs Darwin product headless (available:true). Failure mocks owner down.
 */
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { clickBracket, defineActions } = require('../_util.js')
const { gotoHost, waitDock } = require('../host.js')

const FLOW_KEYS = [
  'chrome.home.scopeLinked',
  'library.runStore.unavailable',
  'library.runStore.probing',
  'chrome.home.discoverModeBle',
  'chrome.home.discoverModeLan',
  'chrome.home.discoverModeScan',
  'chrome.home.discoverSelf',
]
for (const key of FLOW_KEYS) assertKeyInBothLocales(key)

/**
 * @param {import('playwright').Page} page
 * @param {string} origin
 */
async function fetchReplicaStatus(page, origin) {
  const res = await page.request.post(new URL('/__sepzok_replica/rpc', origin).href, {
    data: { method: 'status' },
  })
  if (!res.ok()) {
    throw new Error(
      `web-replica-linked: status RPC HTTP ${res.status()}`,
    )
  }
  const wrap = await res.json()
  const body =
    wrap?.body && typeof wrap.body === 'object' ? wrap.body : wrap
  return body && typeof body === 'object' ? body : {}
}

/**
 * @param {import('playwright').Page} page
 * @param {string} origin
 */
async function assertReplicaOwnerOk(page, origin) {
  const res = await page.request.get(new URL('/__sepzok_replica/ok', origin).href)
  if (!res.ok()) {
    throw new Error(
      `web-replica-linked: /__sepzok_replica/ok HTTP ${res.status()} — start Vite on Darwin without SEPZOK_REPLICA_OWNER=0`,
    )
  }
  const body = await res.json()
  if (body?.available !== true) {
    throw new Error(
      `web-replica-linked: replica owner unavailable (${JSON.stringify(body)}). Product headless must share SEPZOK_DATA_DIR + stable prefs.`,
    )
  }
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function webReplicaLinkedFlow(locale) {
  const scopeLinked = hostCopy(locale, 'chrome.home.scopeLinked')
  const unavailable = hostCopy(locale, 'library.runStore.unavailable')
  const modeBle = hostCopy(locale, 'chrome.home.discoverModeBle')
  const modeLan = hostCopy(locale, 'chrome.home.discoverModeLan')
  const modeScan = hostCopy(locale, 'chrome.home.discoverModeScan')
  const discoverSelf = hostCopy(locale, 'chrome.home.discoverSelf')
  return {
    id: `web-replica-linked-${locale}`,
    flowId: 'web-replica-linked',
    title:
      locale === 'en'
        ? 'Web Linked replica owner'
        : '网页互联与发现方式',
    articleId: 'web-replica-linked',
    locale,
    auth: 'session',
    chapterTitles: {
      linked: locale === 'en' ? 'Linked' : '互联',
    },
    stepMeta: [
      {
        stepId: 'owner-ready',
        title:
          locale === 'en'
            ? 'Linked with local owner'
            : '本机所有者已就绪',
        chapterId: 'linked',
      },
      {
        stepId: 'discover-mode',
        title:
          locale === 'en'
            ? 'Discover transport'
            : '发现方式切换',
        chapterId: 'linked',
      },
      {
        stepId: 'owner-down',
        title:
          locale === 'en'
            ? 'Owner down — no live code'
            : '所有者不可用 · 无本机短码',
        chapterId: 'linked',
      },
    ],
    async prepareState(page, _session, ctx) {
      await assertReplicaOwnerOk(page, ctx.origin)
      const status = await fetchReplicaStatus(page, ctx.origin)
      const mode = String(status.discover_mode || '').trim()
      if (mode !== 'ble' && mode !== 'lan_multicast') {
        throw new Error(
          `web-replica-linked: owner discover_mode must be ble|lan_multicast, got ${JSON.stringify(mode)} status=${JSON.stringify({ ble_available: status.ble_available, ble_advertising: status.ble_advertising, running: status.running })}`,
        )
      }
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      return {
        origin: ctx.origin,
        discoverMode: mode,
        expectModeLabel: mode === 'ble' ? modeBle : modeLan,
      }
    },
    steps: {
      'owner-ready': clickBracket({
        beforeTitle: scopeLinked,
        clickTitle: scopeLinked,
        afterTitle: scopeLinked,
        label: scopeLinked,
        getTarget: (page) => page.getByTestId('home-device-menu-trigger'),
        afterWait: async (page) => {
          // Connect opens the always-mounted sheet host (mine volume stays);
          // do not wait for linked-home-panel (that is the linked volume body).
          const connectBtn = page.getByTestId('home-device-connect-other')
          if (!(await connectBtn.isVisible().catch(() => false))) {
            await page.getByTestId('home-device-menu-trigger').click()
            await connectBtn.waitFor({ state: 'visible', timeout: 10_000 })
          }
          await connectBtn.click()
          const needDesktop = page.getByTestId('dsh-linked-need-desktop')
          if (await needDesktop.isVisible().catch(() => false)) {
            throw new Error(
              'web-replica-linked: need-desktop must not show when sidecar is healthy',
            )
          }
          await page.getByTestId('linked-device-sheet').waitFor({
            state: 'visible',
            timeout: 30_000,
          })
          const code = page.getByTestId('linked-local-code')
          await code.waitFor({ state: 'visible', timeout: 30_000 })
          await page
            .waitForFunction(
              () => {
                const el = document.querySelector(
                  '[data-testid="linked-local-code"]',
                )
                const text = (el?.textContent || '').trim()
                return /^[A-Z0-9]{4}$/.test(text)
              },
              undefined,
              { timeout: 30_000 },
            )
            .catch(async () => {
              const text = ((await code.textContent()) || '').trim()
              throw new Error(
                `web-replica-linked: expected stable 4-char local code, got ${JSON.stringify(text)}`,
              )
            })
        },
        getAfterTarget: (page) => page.getByTestId('linked-local-code'),
      }),
      'discover-mode': defineActions([
        {
          actionId: 'discover-mode-tip',
          title:
            locale === 'en' ? 'Mode on home tip' : '顶栏发现方式',
          captureStill: true,
          run: async (page, _session, state) => {
            const expect = String(state?.expectModeLabel || '').trim()
            if (!expect) {
              throw new Error('web-replica-linked: missing expectModeLabel')
            }
            // Discover mode lives on「发现我」sheet (not home tip bar).
            const sheet = page.getByTestId('linked-device-sheet')
            if (await sheet.isVisible().catch(() => false)) {
              const close = page.getByTestId('linked-device-sheet-close')
              if (await close.isVisible().catch(() => false)) {
                await close.click()
              } else {
                await page.keyboard.press('Escape').catch(() => {})
              }
              await sheet.waitFor({ state: 'hidden', timeout: 10_000 })
            }
            for (const id of ['linked-discover-self-sheet']) {
              const open = page.getByTestId(id)
              if (await open.isVisible().catch(() => false)) {
                const close = page.getByTestId('linked-discover-self-close')
                if (await close.isVisible().catch(() => false)) {
                  await close.click()
                } else {
                  await page.keyboard.press('Escape').catch(() => {})
                }
                await open.waitFor({ state: 'hidden', timeout: 10_000 })
              }
            }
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
            // No transport switch: the sheet shows the code and arms discovery itself.
            await page.getByTestId('linked-discover-self-qr').waitFor({
              state: 'visible',
              timeout: 10_000,
            })
            if ((await page.getByTestId('linked-discover-transport').count()) > 0) {
              throw new Error(
                'web-replica-linked: discover sheet must not carry a transport switch',
              )
            }
            return {}
          },
        },
      ]),
      'owner-down': defineActions([
        {
          actionId: 'owner-down-before',
          title: unavailable,
          captureStill: true,
          run: async (page, _session, state) => {
            const origin = state?.origin
            if (!origin) throw new Error('web-replica-linked: missing origin')
            await page.unroute('**/__sepzok_replica/ok').catch(() => {})
            await page.route('**/__sepzok_replica/ok', async (route) => {
              await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                  ok: true,
                  available: false,
                  origin: null,
                  platform: 'darwin',
                }),
              })
            })
            await gotoHost(page, origin, { locale, auth: 'session' })
            await waitDock(page, locale)
            // Sheet host stays mounted; full-page unavailable is skipped.
            // Live short code must not appear when owner reports unavailable.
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
            const code = page.getByTestId('linked-local-code')
            if (await code.isVisible().catch(() => false)) {
              const text = ((await code.textContent()) || '').trim()
              if (/^[A-Z0-9]{4}$/.test(text) && text !== '----') {
                throw new Error(
                  `web-replica-linked: must not show live local code when owner is down, got ${JSON.stringify(text)}`,
                )
              }
            }
            return {}
          },
        },
        {
          actionId: 'owner-down-no-code',
          title: unavailable,
          captureStill: true,
          run: async (page) => {
            const code = page.getByTestId('linked-local-code')
            if (await code.isVisible().catch(() => false)) {
              const text = ((await code.textContent()) || '').trim()
              if (/^[A-Z0-9]{4}$/.test(text) && text !== '----') {
                throw new Error(
                  `web-replica-linked: owner-down still shows live code ${JSON.stringify(text)}`,
                )
              }
            }
            return {}
          },
        },
      ]),
    },
  }
}

module.exports = { webReplicaLinkedFlow }
