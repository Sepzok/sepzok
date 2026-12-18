// @ts-check
/**
 * User result: pick a mine device (product modal) → mesh host-rpc → light app
 * shows the peer answer. Same contract as builtin demo-mine-host-chat
 * (sepzok.reply.chat / mine-host-mesh). No settings+probe banner path.
 * (Web cannot run on-device short reply; mesh still uses the same pick + hostRpc contract.)
 */
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, waitDock } = require('../host.js')

const FLOW_KEYS = ['settings.mineDevices.pickTitle.chatReply']
for (const key of FLOW_KEYS) assertKeyInBothLocales(key)

const PEER_ORIGIN = 'http://192.168.9.9:8765'
const PEER_B = 'http://192.168.9.7:8765'
const APP_ID = 'e2e-mine-host-mesh'

const MESH_APP_HTML = `<!doctype html>
<html><head><meta charset="utf-8"/><title>问电脑</title></head>
<body>
  <main data-testid="mesh-chat-root">准备中…</main>
  <script>
  ;(function () {
    var root = document.querySelector('[data-testid="mesh-chat-root"]')
    try {
      var text = localStorage.getItem('meshAnswer') || ''
      if (text) {
        root.textContent = text
        root.setAttribute('data-mesh-ok', '1')
      } else {
        root.textContent = '还没有回答'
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
function mineHostComputeFlow(locale) {
  const title =
    locale === 'en' ? 'Mine device host engines' : '我的设备宿主引擎'
  const deskName = locale === 'en' ? 'Study computer' : '书房的电脑'
  const deskB = locale === 'en' ? 'Kitchen tablet' : '厨房平板'
  const pickTitle = hostCopy(locale, 'settings.mineDevices.pickTitle.chatReply')

  return {
    id: `mine-host-compute-${locale}`,
    flowId: 'mine-host-compute',
    title,
    locale,
    auth: 'session',
    chapterTitles: {
      pick: locale === 'en' ? 'Pick device' : '选择设备',
      result: locale === 'en' ? 'Answer in app' : '应用里的回答',
    },
    stepMeta: [
      {
        stepId: 'open-app-pick',
        title: pickTitle,
        chapterId: 'pick',
      },
      {
        stepId: 'app-answer',
        title: locale === 'en' ? 'Answer in app' : '应用里的回答',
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
            deviceId: 'desk_host_e2e',
            name,
            origin: peerOrigin,
          })
          probe.mineDevices('join', {
            deviceId: 'desk_host_e2e_b',
            name: nameB,
            origin: peerB,
          })
          await probe.mineEnv('seedHostMesh', {
            localReady: { 'chat.reply': false },
            peers: [
              {
                origin: peerOrigin,
                slots: [{ slot: 'chat.reply', ready: true }],
              },
              {
                origin: peerB,
                slots: [{ slot: 'chat.reply', ready: true }],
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
            name: '问电脑',
            entry: 'index.html',
            files: { 'index.html': html },
            capabilities: { open: true },
          }
          const imported = await probe.importLightAppPackage(JSON.stringify(pack))
          if (!imported?.ok || !imported.id) {
            throw new Error(`seed mesh app: ${JSON.stringify(imported)}`)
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
      if (!appId) throw new Error('mine-host-compute: mesh app missing')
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
            // Product device-name list when several mine peers can serve the slot.
            await page.evaluate(
              ({ peerOrigin, peerB, deskName, deskB }) =>
                window.__sepzokHostProbe.mineEnv('showDevicePick', {
                  slot: 'chat.reply',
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
            const heading = page
              .locator('.modal-header h2')
              .filter({ hasText: pickTitle })
            await heading.waitFor({ state: 'visible', timeout: 10_000 })
            const item = page
              .getByTestId('mine-device-pick-item')
              .filter({ hasText: state.deskName })
              .first()
            await item.waitFor({ state: 'visible', timeout: 10_000 })
            await session.docClick(page, item)
            await modal.waitFor({ state: 'hidden', timeout: 15_000 })
            // Real mesh host-rpc to the chosen mine peer (hooks return mesh-e2e).
            const rpc = await page.evaluate((peerOrigin) =>
              window.__sepzokHostProbe.mineEnv('hostRpc', {
                peerOrigin,
                slot: 'chat.reply',
                method: 'chat',
                body: { prompt: '你好' },
              }),
              PEER_ORIGIN,
            )
            if (!rpc?.ok || !rpc.result?.ok || rpc.result.body?.text !== 'mesh-e2e') {
              throw new Error(`hostRpc: ${JSON.stringify(rpc)}`)
            }
            const wrote = await page.evaluate(
              async ({ appId, text }) => {
                const probe = window.__sepzokHostProbe
                return probe.replaceAppStorage(appId, { meshAnswer: text })
              },
              { appId: state.appId, text: 'mesh-e2e' },
            )
            if (!wrote?.ok) {
              throw new Error(`replaceAppStorage: ${JSON.stringify(wrote)}`)
            }
          },
        },
      ]),
      'app-answer': defineActions([
        {
          actionId: 'see-answer',
          type: 'custom',
          title: locale === 'en' ? 'Answer in app' : '应用里的回答',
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
              .locator('[data-testid="mesh-chat-root"][data-mesh-ok="1"]')
              .waitFor({ state: 'visible', timeout: 20_000 })
            const text = (
              (await frame.getByTestId('mesh-chat-root').innerText()) || ''
            ).trim()
            if (text !== 'mesh-e2e') {
              throw new Error(
                `mine-host-compute: expected mesh-e2e in app, got ${JSON.stringify(text)}`,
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

module.exports = { mineHostComputeFlow }
