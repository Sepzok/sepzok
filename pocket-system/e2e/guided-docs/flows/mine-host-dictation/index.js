// @ts-check
/**
 * User result: pick a mine device → mesh speech.asr recognize → light app
 * shows the peer transcript. Same contract as builtin demo-mine-host-dictation
 * (sepzok.speech.recognize / mine-host-speech). No settings+probe banner path.
 */
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, waitDock } = require('../host.js')

const FLOW_KEYS = ['settings.mineDevices.pickTitle.asr']
for (const key of FLOW_KEYS) assertKeyInBothLocales(key)

const PEER_ORIGIN = 'http://192.168.9.9:8765'
const PEER_B = 'http://192.168.9.7:8765'
const APP_ID = 'e2e-mine-host-dictation'

const MESH_APP_HTML = `<!doctype html>
<html><head><meta charset="utf-8"/><title>跨设备听写</title></head>
<body>
  <main data-testid="mesh-dictation-root">准备中…</main>
  <script>
  ;(function () {
    var root = document.querySelector('[data-testid="mesh-dictation-root"]')
    try {
      var text = localStorage.getItem('meshTranscript') || ''
      if (text) {
        root.textContent = text
        root.setAttribute('data-mesh-ok', '1')
      } else {
        root.textContent = '还没有识别结果'
        root.setAttribute('data-mesh-err', '1')
      }
    } catch (e) {
      root.textContent = String(e)
      root.setAttribute('data-mesh-err', '1')
    }
  })()
  </script>
</body></html>`

/**
 * @param {import('playwright').Page} page
 */
function runAppFrame(page) {
  return page
    .locator('.runner-shell:not(.runner-shell-home) iframe.runner-frame')
    .filter({ visible: true })
    .first()
    .contentFrame()
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function mineHostDictationFlow(locale) {
  const title =
    locale === 'en' ? 'Mine device dictation' : '我的设备听写'
  const deskName = locale === 'en' ? 'Study computer' : '书房的电脑'
  const deskB = locale === 'en' ? 'Kitchen tablet' : '厨房平板'
  const pickTitle = hostCopy(locale, 'settings.mineDevices.pickTitle.asr')

  return {
    id: `mine-host-dictation-${locale}`,
    flowId: 'mine-host-dictation',
    title,
    locale,
    auth: 'session',
    chapterTitles: {
      pick: locale === 'en' ? 'Pick device' : '选择设备',
      switch: locale === 'en' ? 'Switch device' : '换一台',
      result: locale === 'en' ? 'Transcript in app' : '应用里的识别结果',
    },
    stepMeta: [
      {
        stepId: 'open-app-pick',
        title: pickTitle,
        chapterId: 'pick',
      },
      {
        stepId: 'switch-device',
        title: locale === 'en' ? 'Switch device' : '换一台',
        chapterId: 'switch',
      },
      {
        stepId: 'app-transcript',
        title: locale === 'en' ? 'Transcript in app' : '应用里的识别结果',
        chapterId: 'result',
      },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await page.waitForFunction(
        () =>
          typeof window.__sepzokHostProbe?.mineDevices === 'function' &&
          typeof window.__sepzokHostProbe?.mineEnv === 'function',
        null,
        { timeout: 20_000 },
      )
      const appId = await page.evaluate(
        async ({
          peerOrigin,
          peerB,
          deskName: name,
          deskB: nameB,
          appId,
          html,
        }) => {
          const probe = window.__sepzokHostProbe
          await probe.mineEnv('resetHooks')
          try {
            localStorage.removeItem('sepzok.mineHostPrefer.v1')
          } catch {
            /* */
          }
          probe.mineDevices('ensureLocal', { name: '手机' })
          probe.mineDevices('join', {
            deviceId: 'desk_asr_e2e',
            name,
            origin: peerOrigin,
          })
          probe.mineDevices('join', {
            deviceId: 'desk_asr_e2e_b',
            name: nameB,
            origin: peerB,
          })
          await probe.mineEnv('seedHostMesh', {
            localReady: { 'speech.asr': false },
            peers: [
              {
                origin: peerOrigin,
                slots: [{ slot: 'speech.asr', ready: true }],
              },
              {
                origin: peerB,
                slots: [{ slot: 'speech.asr', ready: true }],
              },
            ],
          })
          await probe.mineEnv('setShare', { allowCompute: true })
          const pack = {
            format: 'sepzok-app',
            protocol: 'open-app',
            version: 1,
            package_key: appId,
            package_version: '1.0.0',
            name: '跨设备听写',
            entry: 'index.html',
            files: { 'index.html': html },
            capabilities: { open: true },
          }
          const imported = await probe.importLightAppPackage(JSON.stringify(pack))
          if (!imported?.ok || !imported.id) {
            throw new Error(`seed dictation app: ${JSON.stringify(imported)}`)
          }
          return imported.id
        },
        {
          peerOrigin: PEER_ORIGIN,
          peerB: PEER_B,
          deskName,
          deskB,
          appId: APP_ID,
          html: MESH_APP_HTML,
        },
      )
      if (!appId) throw new Error('mine-host-dictation: mesh app missing')
      return { deskName, deskB, appId }
    },
    steps: {
      'open-app-pick': defineActions([
        {
          actionId: 'pick-device',
          type: 'custom',
          title: pickTitle,
          captureStill: true,
          async run(page, session, state) {
            await page.evaluate(
              ({ peerOrigin, peerB, deskName, deskB }) =>
                window.__sepzokHostProbe.mineEnv('showDevicePick', {
                  slot: 'speech.asr',
                  candidates: [
                    { origin: peerOrigin, deviceName: deskName },
                    { origin: peerB, deviceName: deskB },
                  ],
                }),
              {
                peerOrigin: PEER_ORIGIN,
                peerB: PEER_B,
                deskName: state.deskName,
                deskB: state.deskB,
              },
            )
            const modal = page.getByTestId('mine-device-pick-modal')
            await modal.waitFor({ state: 'visible', timeout: 15_000 })
            const heading = page.locator('.modal-header h2').filter({ hasText: pickTitle })
            await heading.waitFor({ state: 'visible', timeout: 10_000 })
            const item = page
              .getByTestId('mine-device-pick-item')
              .filter({ hasText: state.deskName })
              .first()
            await item.waitFor({ state: 'visible', timeout: 10_000 })
            await session.docClick(page, item)
            await modal.waitFor({ state: 'hidden', timeout: 15_000 })
            const rpc = await page.evaluate((peerOrigin) =>
              window.__sepzokHostProbe.mineEnv('hostRpc', {
                peerOrigin,
                slot: 'speech.asr',
                method: 'recognize',
                body: { audioBase64: 'QQ==', format: 'wav', sampleRate: 16000 },
              }),
              PEER_ORIGIN,
            )
            if (!rpc?.ok || !rpc.result?.ok || rpc.result.body?.text !== 'mesh-e2e') {
              throw new Error(`hostRpc recognize: ${JSON.stringify(rpc)}`)
            }
            const wrote = await page.evaluate(
              async ({ appId, text }) => {
                const probe = window.__sepzokHostProbe
                return probe.replaceAppStorage(appId, { meshTranscript: text })
              },
              { appId: state.appId, text: 'mesh-e2e' },
            )
            if (!wrote?.ok) {
              throw new Error(`replaceAppStorage: ${JSON.stringify(wrote)}`)
            }
          },
        },
      ]),
      'switch-device': defineActions([
        {
          actionId: 'switch-clears-sticky',
          type: 'custom',
          title: locale === 'en' ? 'Switch device' : '换一台',
          captureStill: true,
          async run(page, session, state) {
            await page.evaluate(
              ({ peerOrigin, deskName }) => {
                const probe = window.__sepzokHostProbe
                // Sticky prefer so「换一台」must clear it before the list reappears.
                try {
                  const cur = JSON.parse(
                    localStorage.getItem('sepzok.mineHostPrefer.v1') || '{}',
                  )
                  cur['speech.asr'] = peerOrigin
                  localStorage.setItem(
                    'sepzok.mineHostPrefer.v1',
                    JSON.stringify(cur),
                  )
                } catch {
                  /* */
                }
                return probe.mineEnv('noteSlotActive', {
                  slot: 'speech.asr',
                  origin: peerOrigin,
                  deviceName: deskName,
                  showSwitch: true,
                })
              },
              { peerOrigin: PEER_ORIGIN, deskName: state.deskName },
            )
            const bar = page.getByTestId('mine-slot-switch-bar')
            await bar.waitFor({ state: 'visible', timeout: 10_000 })
            await session.docClick(
              page,
              page.getByTestId('mine-slot-switch-btn'),
            )
            // Clears sticky then force-opens the multi-peer name list.
            const modal = page.getByTestId('mine-device-pick-modal')
            await modal.waitFor({ state: 'visible', timeout: 15_000 })
            const heading = page
              .locator('.modal-header h2')
              .filter({ hasText: pickTitle })
            await heading.waitFor({ state: 'visible', timeout: 10_000 })
            await session.docClick(
              page,
              page
                .getByTestId('mine-device-pick-item')
                .filter({ hasText: state.deskB })
                .first(),
            )
            await modal.waitFor({ state: 'hidden', timeout: 15_000 })
          },
        },
      ]),
      'app-transcript': defineActions([
        {
          actionId: 'see-transcript',
          type: 'custom',
          title: locale === 'en' ? 'Transcript in app' : '应用里的识别结果',
          captureStill: true,
          async run(page, session, state) {
            const opened = await page.evaluate(
              (id) => window.__sepzokHostProbe.openApp(id),
              state.appId,
            )
            if (!opened?.ok) {
              throw new Error(`openApp: ${JSON.stringify(opened)}`)
            }
            const frame = runAppFrame(page)
            await frame
              .locator('[data-testid="mesh-dictation-root"][data-mesh-ok="1"]')
              .waitFor({ state: 'visible', timeout: 20_000 })
            const text = (
              (await frame.getByTestId('mesh-dictation-root').innerText()) || ''
            ).trim()
            if (text !== 'mesh-e2e') {
              throw new Error(
                `mine-host-dictation: expected mesh-e2e in app, got ${JSON.stringify(text)}`,
              )
            }
            await session.docClick(page, page.locator('.runner-shell').first(), {
              click: false,
              label: text,
            })
          },
        },
      ]),
    },
  }
}

module.exports = { mineHostDictationFlow }
