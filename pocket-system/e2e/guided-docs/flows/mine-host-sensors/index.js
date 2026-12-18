// @ts-check
/**
 * W3: mine host-session sensors — open/close via probe; consent UI stills.
 * Stills for third-party review; no chapter video in this wave.
 */
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { openMineCircle } = require('../../settingsDevices.js')
const { defineActions } = require('../_util.js')
const { gotoHost, tab, waitDock } = require('../host.js')

const FLOW_KEYS = [
  'settings.hub.deviceConnections',
  'settings.mineDevices.shareSensors',
  'settings.mineDevices.sensorConsentTitle',
  'settings.mineDevices.sensorAllow',
]
for (const key of FLOW_KEYS) assertKeyInBothLocales(key)

const PEER_ORIGIN = 'http://192.168.9.9:8765'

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
function mineHostSensorsFlow(locale) {
  const title =
    locale === 'en' ? 'Mine device microphone' : '我的设备麦克风'
  const deskName = locale === 'en' ? 'Study computer' : '书房的电脑'

  return {
    id: `mine-host-sensors-${locale}`,
    flowId: 'mine-host-sensors',
    title,
    locale,
    auth: 'session',
    chapterTitles: {
      share: locale === 'en' ? 'Share sensors' : '分享传感器',
      consent: locale === 'en' ? 'Allow mic' : '允许麦克风',
      session: locale === 'en' ? 'Host session' : '传感器会话',
    },
    stepMeta: [
      {
        stepId: 'share-sensors',
        title: hostCopy(locale, 'settings.mineDevices.shareSensors'),
        chapterId: 'share',
      },
      {
        stepId: 'sensor-consent',
        title: hostCopy(locale, 'settings.mineDevices.sensorConsentTitle'),
        chapterId: 'consent',
      },
      {
        stepId: 'open-session',
        title: locale === 'en' ? 'Open mic session' : '开启麦克风会话',
        chapterId: 'session',
      },
      {
        stepId: 'pull-audio',
        title: locale === 'en' ? 'Pull mic audio' : '拉取麦克风录音',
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
      await page.waitForFunction(
        () => typeof window.__sepzokHostProbe?.mineEnv === 'function',
        null,
        { timeout: 20_000 },
      )
      await page.evaluate(
        async ({ peerOrigin, deskName: name }) => {
          const probe = window.__sepzokHostProbe
          await probe.mineEnv('resetHooks')
          probe.mineDevices('ensureLocal', { name: '手机' })
          probe.mineDevices('join', {
            deviceId: 'desk_sensor_e2e',
            name,
            origin: peerOrigin,
          })
          await probe.mineEnv('seedHostMesh', {
            localReady: { 'speech.mic': false },
            peerOrigin,
            slots: [{ slot: 'speech.mic', ready: true }],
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
      'sensor-consent': defineActions([
        {
          actionId: 'consent-ui',
          type: 'custom',
          title: hostCopy(locale, 'settings.mineDevices.sensorAllow'),
          captureStill: true,
          async run(page) {
            await page.evaluate(() =>
              window.__sepzokHostProbe.mineEnv('showSensorConsent', {
                slot: 'speech.mic',
                sessionId: 'hs_ui',
              }),
            )
            await page
              .getByTestId('mine-sensor-consent-modal')
              .waitFor({ state: 'visible', timeout: 10_000 })
            // Capture still while Allow is visible; then confirm.
            await page.waitForTimeout(300)
          },
        },
      ]),
      'open-session': defineActions([
        {
          actionId: 'open',
          type: 'custom',
          title: locale === 'en' ? 'Open mic session' : '开启麦克风会话',
          captureStill: true,
          async run(page) {
            await page.evaluate(() =>
              window.__sepzokHostProbe.mineEnv('completeSensorConsent', {
                allowed: true,
              }),
            )
            await page
              .getByTestId('mine-sensor-consent-modal')
              .waitFor({ state: 'hidden', timeout: 5_000 })
              .catch(() => {})
            const res = await page.evaluate((peerOrigin) =>
              window.__sepzokHostProbe.mineEnv('hostSession', {
                peerOrigin,
                op: 'open',
                slot: 'speech.mic',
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
              let el = document.querySelector('[data-testid="mine-mesh-session-banner"]')
              if (!el) {
                el = document.createElement('div')
                el.setAttribute('data-testid', 'mine-mesh-session-banner')
                el.style.cssText =
                  'position:fixed;inset:auto 12px 96px 12px;z-index:99999;padding:12px 16px;border-radius:12px;background:#06c;color:#fff;font-size:16px;'
                document.body.appendChild(el)
              }
              el.textContent = `麦克风会话已开：${id}`
            }, res.result.body.sessionId)
            await page
              .getByTestId('mine-mesh-session-banner')
              .waitFor({ state: 'visible' })
          },
        },
      ]),
      'pull-audio': defineActions([
        {
          actionId: 'pull',
          type: 'custom',
          title: locale === 'en' ? 'Pull mic audio' : '拉取麦克风录音',
          captureStill: true,
          async run(page) {
            const pull = await page.evaluate((peerOrigin) =>
              window.__sepzokHostProbe.mineEnv('hostRpc', {
                peerOrigin,
                slot: 'speech.mic',
                method: 'oneshot',
                body: { sessionId: 'hs_e2e', ms: 800 },
              }),
              PEER_ORIGIN,
            )
            const audio = pull?.result?.body?.audioBase64
            if (!pull?.ok || !pull?.result?.ok || typeof audio !== 'string' || !audio) {
              throw new Error(`mic oneshot pull: ${JSON.stringify(pull)}`)
            }
            await page.evaluate((len) => {
              let el = document.querySelector('[data-testid="mine-mesh-mic-pull"]')
              if (!el) {
                el = document.createElement('div')
                el.setAttribute('data-testid', 'mine-mesh-mic-pull')
                el.style.cssText =
                  'position:fixed;inset:auto 12px 96px 12px;z-index:99999;padding:12px 16px;border-radius:12px;background:#0a7;color:#fff;font-size:16px;'
                document.body.appendChild(el)
              }
              el.textContent = `已收到录音 ${len} 字节`
            }, audio.length)
            await page
              .getByTestId('mine-mesh-mic-pull')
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
              let el = document.querySelector('[data-testid="mine-mesh-session-closed"]')
              if (!el) {
                el = document.createElement('div')
                el.setAttribute('data-testid', 'mine-mesh-session-closed')
                el.style.cssText =
                  'position:fixed;inset:auto 12px 96px 12px;z-index:99999;padding:12px 16px;border-radius:12px;background:#444;color:#fff;font-size:16px;'
                document.body.appendChild(el)
              }
              el.textContent = '麦克风会话已结束'
            })
            await page
              .getByTestId('mine-mesh-session-closed')
              .waitFor({ state: 'visible' })
          },
        },
      ]),
    },
  }
}

module.exports = { mineHostSensorsFlow }
