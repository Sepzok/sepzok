// @ts-check
/**
 * Mine host-session camera — open/close via probe; consent + JPEG frame pull.
 * Stills for third-party review; chapter video only after PASS.
 */
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { openMineCircle } = require('../../settingsDevices.js')
const { defineActions } = require('../_util.js')
const { gotoHost, tab, waitDock } = require('../host.js')

const FLOW_KEYS = [
  'settings.hub.deviceConnections',
  'settings.mineDevices.shareSensors',
  'settings.mineDevices.sensorConsentTitle',
  'settings.mineDevices.sensorConsentCamera',
  'settings.mineDevices.sensorAllow',
]
for (const key of FLOW_KEYS) assertKeyInBothLocales(key)

const PEER_ORIGIN = 'http://192.168.9.9:8765'

/**
 * @param {import('playwright').Page} page
 */
async function waitProbe(page) {
  await page.waitForFunction(
    () => typeof window.__sepzokHostProbe?.mineEnv === 'function',
    null,
    { timeout: 20_000 },
  )
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function openDeviceConnections(page, locale) {
  const hub = hostCopy(locale, 'settings.hub.deviceConnections')
  await tab(page, 'settings').click()
  await page.locator('.page.settings-page').filter({ visible: true }).first()
  await page
    .getByText(hub, { exact: true })
    .filter({ visible: true })
    .first()
    .click()
  await openMineCircle(page, locale)
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function mineHostCameraFlow(locale) {
  const title =
    locale === 'en' ? 'Mine device camera' : '我的设备相机'
  const deskName = locale === 'en' ? 'Study computer' : '书房的电脑'

  return {
    id: `mine-host-camera-${locale}`,
    flowId: 'mine-host-camera',
    title,
    locale,
    auth: 'session',
    chapterTitles: {
      share: locale === 'en' ? 'Share sensors' : '分享传感器',
      consent: locale === 'en' ? 'Allow camera' : '允许相机',
      session: locale === 'en' ? 'Camera session' : '相机会话',
    },
    stepMeta: [
      {
        stepId: 'share-sensors',
        title: hostCopy(locale, 'settings.mineDevices.shareSensors'),
        chapterId: 'share',
      },
      {
        stepId: 'camera-consent',
        title: hostCopy(locale, 'settings.mineDevices.sensorConsentCamera'),
        chapterId: 'consent',
      },
      {
        stepId: 'open-session',
        title: locale === 'en' ? 'Open camera session' : '开启相机会话',
        chapterId: 'session',
      },
      {
        stepId: 'pull-frame',
        title: locale === 'en' ? 'Pull camera frame' : '拉取相机画面',
        chapterId: 'session',
      },
      {
        stepId: 'close-session',
        title: locale === 'en' ? 'Close session' : '结束会话',
        chapterId: 'session',
      },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await waitProbe(page)
      await page.evaluate(
        async ({ peerOrigin, deskName: name }) => {
          const probe = window.__sepzokHostProbe
          await probe.mineEnv('resetHooks')
          probe.mineDevices('ensureLocal', { name: '手机' })
          probe.mineDevices('join', {
            deviceId: 'desk_camera_e2e',
            name,
            origin: peerOrigin,
          })
          await probe.mineEnv('seedHostMesh', {
            localReady: { 'device.camera': false },
            peerOrigin,
            slots: [{ slot: 'device.camera', ready: true }],
          })
          await probe.mineEnv('setShare', { allowSensors: true })
        },
        { peerOrigin: PEER_ORIGIN, deskName },
      )
      await openDeviceConnections(page, locale)
      return { deskName }
    },
    steps: {
      'share-sensors': defineActions([
        {
          actionId: 'share-ui',
          type: 'custom',
          title: hostCopy(locale, 'settings.mineDevices.shareSensors'),
          captureStill: true,
          async run(page) {
            await page
              .getByTestId('mine-host-share-sensors')
              .waitFor({ state: 'visible', timeout: 10_000 })
          },
        },
      ]),
      'camera-consent': defineActions([
        {
          actionId: 'consent-ui',
          type: 'custom',
          title: hostCopy(locale, 'settings.mineDevices.sensorAllow'),
          captureStill: true,
          async run(page) {
            await waitProbe(page)
            await page.evaluate(() =>
              window.__sepzokHostProbe.mineEnv('showSensorConsent', {
                slot: 'device.camera',
                sessionId: 'hs_ui_cam',
              }),
            )
            await page
              .getByTestId('mine-sensor-consent-modal')
              .waitFor({ state: 'visible', timeout: 10_000 })
            await page
              .getByTestId('mine-sensor-consent-body')
              .waitFor({ state: 'visible' })
            await page.waitForTimeout(300)
          },
        },
      ]),
      'open-session': defineActions([
        {
          actionId: 'open',
          type: 'custom',
          title: locale === 'en' ? 'Open camera session' : '开启相机会话',
          captureStill: true,
          async run(page) {
            await waitProbe(page)
            await page.evaluate(() =>
              window.__sepzokHostProbe.mineEnv('completeSensorConsent', {
                allowed: true,
              }),
            )
            await page
              .getByTestId('mine-sensor-consent-modal')
              .waitFor({ state: 'hidden', timeout: 5_000 })
              .catch(() => {})
            await waitProbe(page)
            const res = await page.evaluate((peerOrigin) =>
              window.__sepzokHostProbe.mineEnv('hostSession', {
                peerOrigin,
                op: 'open',
                slot: 'device.camera',
              }),
              PEER_ORIGIN,
            )
            if (!res?.ok || !res.result?.ok) {
              throw new Error(`open session: ${JSON.stringify(res)}`)
            }
            if (!res.result.body?.sessionId) {
              throw new Error('missing sessionId')
            }
            await page.evaluate((id) => {
              let el = document.querySelector(
                '[data-testid="mine-mesh-camera-session-banner"]',
              )
              if (!el) {
                el = document.createElement('div')
                el.setAttribute(
                  'data-testid',
                  'mine-mesh-camera-session-banner',
                )
                el.style.cssText =
                  'position:fixed;inset:auto 12px 96px 12px;z-index:99999;padding:12px 16px;border-radius:12px;background:#06c;color:#fff;font-size:16px;'
                document.body.appendChild(el)
              }
              el.textContent = `相机会话已开：${id}`
            }, res.result.body.sessionId)
            await page
              .getByTestId('mine-mesh-camera-session-banner')
              .waitFor({ state: 'visible' })
          },
        },
      ]),
      'pull-frame': defineActions([
        {
          actionId: 'pull',
          type: 'custom',
          title: locale === 'en' ? 'Pull camera frame' : '拉取相机画面',
          captureStill: true,
          async run(page) {
            await waitProbe(page)
            // Remount / HMR can drop mesh hooks; re-seed before pull.
            await page.evaluate(
              async (peerOrigin) => {
                const probe = window.__sepzokHostProbe
                await probe.mineEnv('seedHostMesh', {
                  localReady: { 'device.camera': false },
                  peerOrigin,
                  slots: [{ slot: 'device.camera', ready: true }],
                })
                await probe.mineEnv('setShare', { allowSensors: true })
              },
              PEER_ORIGIN,
            )
            const pull = await page.evaluate((peerOrigin) =>
              window.__sepzokHostProbe.mineEnv('hostRpc', {
                peerOrigin,
                slot: 'device.camera',
                method: 'frame',
                body: {
                  sessionId: 'hs_e2e',
                  maxShortSide: 720,
                  facing: 'environment',
                },
              }),
              PEER_ORIGIN,
            )
            const image = pull?.result?.body?.imageBase64
            if (
              !pull?.ok ||
              !pull?.result?.ok ||
              typeof image !== 'string' ||
              !image
            ) {
              throw new Error(`camera frame pull: ${JSON.stringify(pull)}`)
            }
            await page.evaluate((len) => {
              let el = document.querySelector(
                '[data-testid="mine-mesh-camera-pull"]',
              )
              if (!el) {
                el = document.createElement('div')
                el.setAttribute('data-testid', 'mine-mesh-camera-pull')
                el.style.cssText =
                  'position:fixed;inset:auto 12px 96px 12px;z-index:99999;padding:12px 16px;border-radius:12px;background:#0a7;color:#fff;font-size:16px;'
                document.body.appendChild(el)
              }
              el.textContent = `已收到画面 ${len} 字节`
            }, image.length)
            await page
              .getByTestId('mine-mesh-camera-pull')
              .waitFor({ state: 'visible' })
          },
        },
      ]),
      'close-session': defineActions([
        {
          actionId: 'close',
          type: 'custom',
          title: locale === 'en' ? 'Close session' : '结束会话',
          captureStill: true,
          async run(page) {
            await waitProbe(page)
            const res = await page.evaluate((peerOrigin) =>
              window.__sepzokHostProbe.mineEnv('hostSession', {
                peerOrigin,
                op: 'close',
                sessionId: 'hs_e2e',
              }),
              PEER_ORIGIN,
            )
            if (!res?.ok) throw new Error(`close: ${res?.error}`)
            await page.evaluate(() => {
              let el = document.querySelector(
                '[data-testid="mine-mesh-camera-session-closed"]',
              )
              if (!el) {
                el = document.createElement('div')
                el.setAttribute(
                  'data-testid',
                  'mine-mesh-camera-session-closed',
                )
                el.style.cssText =
                  'position:fixed;inset:auto 12px 96px 12px;z-index:99999;padding:12px 16px;border-radius:12px;background:#444;color:#fff;font-size:16px;'
                document.body.appendChild(el)
              }
              el.textContent = '相机会话已结束'
            })
            await page
              .getByTestId('mine-mesh-camera-session-closed')
              .waitFor({ state: 'visible' })
          },
        },
      ]),
    },
  }
}

module.exports = { mineHostCameraFlow }
