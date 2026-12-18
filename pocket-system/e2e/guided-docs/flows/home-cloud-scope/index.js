// @ts-check
/**
 * Home: device menu switches Mine / Linked volumes (no Mine|Linked segment).
 * Confirmed mine peers with origin appear as vertical Sepzok node pages under Mine.
 */
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { clickBracket } = require('../_util.js')
const { gotoHost, waitDock } = require('../host.js')

const FLOW_KEYS = [
  'chrome.home.deviceMenu',
  'chrome.home.mineNodeLocal',
  'chrome.home.mineSwipeNodes',
  'chrome.home.connectOther',
]
for (const key of FLOW_KEYS) assertKeyInBothLocales(key)

/**
 * @param {import('playwright').Page} page
 */
async function openHomeDeviceMenu(page) {
  const panel = page.getByTestId('home-device-menu-panel')
  if (await panel.isVisible().catch(() => false)) return
  const backdrop = page.locator('.linked-home-sheet-backdrop').filter({ visible: true })
  if (await backdrop.count()) {
    await backdrop.first().evaluate((el) => {
      if (el instanceof HTMLElement) el.click()
    })
    await backdrop.first().waitFor({ state: 'hidden', timeout: 8_000 })
  }
  await page.getByTestId('home-device-menu-trigger').click()
  await panel.waitFor({ state: 'visible', timeout: 10_000 })
}

/**
 * @param {import('playwright').Page} page
 */
async function pickHomeDeviceLocal(page) {
  await openHomeDeviceMenu(page)
  await page.locator('[data-testid="home-device-row-local"][data-device-id="local"]').click()
}

/**
 * Switch to Linked volume via menu action (works with zero paired peers).
 * @param {import('playwright').Page} page
 */
async function goHomeLinkedViaMenu(page) {
  await openHomeDeviceMenu(page)
  await page.getByTestId('home-device-connect-other').click()
}

/**
 * @param {import('playwright').Page} page
 * @param {string} deviceId
 * @param {string} name
 * @param {string} origin
 */
async function seedMinePeer(page, deviceId, name, origin) {
  const result = await page.evaluate(
    async ({ deviceId: id, name: n, origin: o }) => {
      const probe = window.__sepzokHostProbe
      if (typeof probe?.mineDevices !== 'function') {
        return { ok: false, error: 'mineDevices probe missing' }
      }
      probe.mineDevices('ensureLocal', { name: '本机' })
      return probe.mineDevices('join', {
        deviceId: id,
        name: n,
        origin: o,
      })
    },
    { deviceId, name, origin },
  )
  if (!result?.ok) {
    throw new Error(
      `home-cloud-scope: seed mine peer failed: ${result?.error || 'unknown'}`,
    )
  }
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function homeCloudScopeFlow(locale) {
  const deviceMenu = hostCopy(locale, 'chrome.home.deviceMenu')
  const connectOther = hostCopy(locale, 'chrome.home.connectOther')
  const peerName = locale === 'en' ? 'Server Sepzok' : '服务器随造'
  const peerId = 'e2e_server_sepzok'
  const peerOrigin = 'http://10.0.0.88:8791'

  return {
    id: `home-cloud-scope-${locale}`,
    flowId: 'home-cloud-scope',
    title: locale === 'en' ? 'Home device menu' : '首页设备菜单',
    articleId: 'home-cloud',
    locale,
    auth: 'session',
    chapterTitles: {
      home: locale === 'en' ? 'Home' : '首页',
    },
    stepMeta: [
      {
        stepId: 'two-scopes',
        title:
          locale === 'en'
            ? 'Device menu opens Linked'
            : '设备菜单进入互联',
        chapterId: 'home',
      },
      {
        stepId: 'mine-peers',
        title: locale === 'en' ? 'Server peer under Mine' : '服务器随造在我的',
        chapterId: 'home',
      },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await page.waitForFunction(
        () => typeof window.__sepzokHostProbe?.mineDevices === 'function',
        null,
        { timeout: 20_000 },
      )
      await seedMinePeer(page, peerId, peerName, peerOrigin)
      // Remount home so mine-home-nodes picks up the seeded peer.
      await goHomeLinkedViaMenu(page)
      await pickHomeDeviceLocal(page)
      return { origin: ctx.origin }
    },
    steps: {
      'two-scopes': clickBracket({
        beforeTitle: deviceMenu,
        clickTitle: connectOther,
        afterTitle: connectOther,
        label: connectOther,
        getTarget: (page) => page.getByTestId('home-device-menu-trigger'),
        afterWait: async (page) => {
          const cloudBtn = page.getByTestId('home-scope-cloud')
          if (await cloudBtn.isVisible().catch(() => false)) {
            throw new Error('home-cloud-scope: home must not show cloud scope')
          }
          if (await page.getByTestId('home-scope-mine').isVisible().catch(() => false)) {
            throw new Error('home-cloud-scope: Mine/Linked segment must be gone')
          }
          if (
            await page.getByTestId('home-scope-linked').isVisible().catch(() => false)
          ) {
            throw new Error('home-cloud-scope: Mine/Linked segment must be gone')
          }
          await openHomeDeviceMenu(page)
          const mineGroup = page.getByTestId('home-device-group-mine')
          await mineGroup.waitFor({ state: 'visible' })
          await mineGroup
            .getByTestId('home-device-row-local')
            .waitFor({ state: 'visible' })
          if ((await page.getByTestId('home-device-group-local').count()) > 0) {
            throw new Error('home-cloud-scope: local group must not render')
          }
          await page.getByTestId('home-device-discover-self').waitFor({
            state: 'visible',
          })
          await page.getByTestId('home-device-connect-other').click()
          await page.getByTestId('home-env-volume').waitFor({ state: 'visible' })
          const linkedSurface = page
            .getByTestId('linked-device-sheet')
            .or(page.getByTestId('linked-home-empty-hint'))
          await linkedSurface.first().waitFor({ state: 'visible' })
        },
        getAfterTarget: (page) =>
          page
            .getByTestId('linked-device-sheet')
            .or(page.getByTestId('linked-home-empty-hint')),
      }),
      'mine-peers': clickBracket({
        beforeTitle: connectOther,
        clickTitle: deviceMenu,
        afterTitle: peerName,
        label: deviceMenu,
        prep: async (page) => {
          const backdrop = page.locator('.linked-home-sheet-backdrop')
          if ((await backdrop.count()) > 0) {
            await backdrop.first().evaluate((el) => el.click())
          }
        },
        getTarget: (page) => page.getByTestId('home-device-menu-trigger'),
        afterWait: async (page) => {
          await openHomeDeviceMenu(page)
          await page
            .locator(
              `[data-testid="home-device-row-mine"][data-device-id="mine:${peerId}"]`,
            )
            .click()
          await page
            .getByTestId('mine-home-nodes')
            .waitFor({ state: 'visible', timeout: 15_000 })
          await page
            .getByTestId('mine-home-node-local')
            .waitFor({ state: 'visible' })
          const peerNode = page.getByTestId(`mine-home-node-${peerId}`)
          await peerNode.waitFor({ state: 'attached' })
          const envId = await peerNode.getAttribute('data-env-id')
          if (!envId || !envId.startsWith('peer:')) {
            throw new Error(
              `home-cloud-scope: expected peer: env id, got ${envId}`,
            )
          }
          await page.waitForFunction(
            (want) => {
              const vol = document.querySelector(
                '[data-testid="home-env-volume"]',
              )
              return (
                vol?.getAttribute('data-env-id') === want &&
                vol?.getAttribute('data-mine-node') === 'peer'
              )
            },
            envId,
            { timeout: 10_000 },
          )
          await page
            .getByTestId('mine-peer-home-grid')
            .waitFor({ state: 'visible', timeout: 10_000 })
          await page.getByTestId('mine-peer-apps').waitFor({ state: 'visible' })
          if (
            await page
              .getByTestId('home-scope-cloud')
              .isVisible()
              .catch(() => false)
          ) {
            throw new Error('home-cloud-scope: cloud scope must stay gone')
          }
        },
        getAfterTarget: (page) =>
          page.getByTestId(`mine-home-node-${peerId}`),
      }),
    },
  }
}

module.exports = { homeCloudScopeFlow }
