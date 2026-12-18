// @ts-check
/**
 * Android emulator ↔ native macos-store (SepzokStoreHeadless).
 * Mechanism lock: e2e/android/open-app-replica-native.mjs
 * This flow is Control Center / illustrated-docs — stills must show visible chrome.
 */
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { clickBracket, defineActions } = require('../_util.js')
const { gotoHost, tab, waitDock } = require('../host.js')

assertKeyInBothLocales('chrome.tab.discover')
assertKeyInBothLocales('library.menu.nearby')
assertKeyInBothLocales('settings.nearby.send.app')
assertKeyInBothLocales('library.menu.importClipboard')

const PACK_PATH = path.join(__dirname, '../../../fixtures/open-app-pack.json')
const REPO_ROOT = path.join(__dirname, '../../../..')
const PACKAGE_KEY = 'oap.e2e.hello'
const APP_NAME = 'OAP 验收问候'

/**
 * @returns {Promise<typeof import('../../../../scripts/lib/emu-oap-discover-bridge.mjs')>}
 */
async function loadBridge() {
  const href = pathToFileURL(
    path.join(REPO_ROOT, 'scripts/lib/emu-oap-discover-bridge.mjs'),
  ).href
  return import(href)
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function openAppReplicaNativeFlow(locale) {
  const discover = hostCopy(locale, 'chrome.tab.discover')
  const nearby = hostCopy(locale, 'library.menu.nearby')
  const sendApp = hostCopy(locale, 'settings.nearby.send.app')
  const importClipboard = hostCopy(locale, 'library.menu.importClipboard')
  const packRaw = fs.readFileSync(PACK_PATH, 'utf8')
  const peerTitle = locale === 'en' ? 'Peer note' : '对端笔记'

  return {
    id: `open-app-replica-native-${locale}`,
    flowId: 'open-app-replica-native',
    title:
      locale === 'en'
        ? 'Emulator ↔ native Mac storage replica'
        : '模拟器与原生 Mac 存储副本',
    articleId: 'open-app-replica',
    needs: 'android',
    locale,
    auth: 'session',
    chapterTitles: {
      discover,
      replica: locale === 'en' ? 'Align with Mac store' : '与运行存储对齐',
    },
    stepMeta: [
      {
        stepId: 'open',
        title: discover,
        chapterId: 'discover',
        articleId: 'open-app-replica',
      },
      {
        stepId: 'nearby',
        title: nearby,
        chapterId: 'discover',
        articleId: 'open-app-replica',
      },
      {
        stepId: 'align',
        title: locale === 'en' ? 'Align with Mac store' : '与运行存储对齐',
        chapterId: 'replica',
        articleId: 'open-app-replica',
      },
    ],
    async prepareState(page, _session, ctx) {
      if (ctx.surface !== 'android') {
        throw new Error(
          'open-app-replica-native: android surface only (use open-app-replica on web)',
        )
      }
      const bridge = await loadBridge()
      const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sepzok-store-docs-'))
      const ownerMac = `docs_mac_${Date.now().toString(36)}`
      const mac = await bridge.startMacosStoreHeadless({
        ownerToken: ownerMac,
        dataDir,
        preferLan: true,
      })
      /** @type {number} */
      let statePort = 0
      const dispose = () => {
        if (statePort) bridge.adbForwardRemove({ port: statePort })
        mac.dispose()
        try {
          fs.rmSync(dataDir, { recursive: true, force: true })
        } catch {
          /* */
        }
      }
      try {
        await bridge.macControl(mac.control, '/control/storage/set', {
          package_key: PACKAGE_KEY,
          key: 'title',
          value: peerTitle,
        })
        await gotoHost(page, ctx.origin, { locale, auth: 'session' })
        await waitDock(page, locale)
        return {
          mac,
          bridge,
          dispose,
          androidPort: 0,
          setPort: (p) => {
            statePort = p
          },
        }
      } catch (err) {
        dispose()
        throw err
      }
    },
    steps: {
      open: clickBracket({
        beforeTitle: discover,
        clickTitle: discover,
        afterTitle: nearby,
        getTarget: (page) => tab(page, 'discover'),
        getAfterTarget: (page) =>
          page.getByRole('button', { name: nearby }).first(),
        afterWait: async (page) => {
          await page
            .getByRole('button', { name: nearby })
            .first()
            .waitFor({ state: 'visible', timeout: 25_000 })
        },
      }),
      nearby: clickBracket({
        beforeTitle: nearby,
        clickTitle: nearby,
        afterTitle: sendApp,
        getTarget: (page) => page.getByRole('button', { name: nearby }).first(),
        getAfterTarget: (page) =>
          page.getByRole('button', { name: sendApp }).first(),
        afterWait: async (page) => {
          await page
            .getByRole('heading', { name: nearby })
            .first()
            .waitFor({ state: 'visible', timeout: 15_000 })
          await page
            .getByRole('button', { name: sendApp })
            .first()
            .waitFor({ state: 'visible', timeout: 15_000 })
        },
      }),
      align: defineActions([
        {
          actionId: 'discover-and-align-native',
          title: locale === 'en' ? 'Align with Mac store' : '与运行存储对齐',
          captureStill: true,
          run: async (page, _session, state) => {
            try {
              // Back to discover menu so import clipboard is visible.
              const back = page.getByRole('button', { name: /返回|Back/i }).first()
              if (await back.count()) {
                await back.click()
                await page
                  .getByRole('button', { name: importClipboard })
                  .first()
                  .waitFor({ state: 'visible', timeout: 15_000 })
              }

              const start = await page.evaluate(async () => {
                const p = window.__sepzokHostProbe
                if (!p?.openAppReplicaRpc) return { ok: false, error: 'probe_missing' }
                const st = p.openAppReplicaRpc('start')
                if (!st.ok) return st
                return p.openAppReplicaRpc('status')
              })
              if (!start.ok) throw new Error(`replica start: ${start.error}`)
              const body = start.body || {}
              const port = Number(body.port || 0)
              if (!port) throw new Error(`no android port: ${JSON.stringify(body)}`)
              state.androidPort = port
              state.setPort?.(port)
              await state.bridge.adbForwardTcp({ port })

              // Android WebView clipboard write is often blocked (document not focused).
              // Import via probe; still leave discover chrome in frame before going home.
              const imported = await page.evaluate(async (text) => {
                const p = window.__sepzokHostProbe
                if (!p?.importLightAppPackage) {
                  return { ok: false, error: 'probe_missing' }
                }
                return p.importLightAppPackage(text)
              }, packRaw)
              if (!imported?.ok) {
                throw new Error(`import failed: ${imported?.error || 'unknown'}`)
              }

              const hit = await page.evaluate(async () => {
                const p = window.__sepzokHostProbe
                const deadline = Date.now() + 20000
                while (Date.now() < deadline) {
                  const row = await p.findAppByPackageKey('oap.e2e.hello')
                  if (row?.id) return row
                  await new Promise((r) => setTimeout(r, 200))
                }
                return null
              })
              if (!hit?.id) throw new Error('oap.e2e.hello not installed')

              await page.evaluate(
                async (appId) => {
                  const p = window.__sepzokHostProbe
                  return p.replaceAppStorage(appId, { local: '本机草稿' })
                },
                hit.id,
              )

              await page.evaluate(
                async (macOrigin) => {
                  const p = window.__sepzokHostProbe
                  return p.openAppReplicaRpc('notePeer', { peer_origin: macOrigin })
                },
                state.mac.origin,
              )

              const deadline = Date.now() + 25000
              let androidPeers = false
              let macPeers = false
              while (Date.now() < deadline) {
                const st = await page.evaluate(async () => {
                  const p = window.__sepzokHostProbe
                  return p.openAppReplicaRpc('status')
                })
                const peers = st.body?.peers || []
                androidPeers = peers.some((p) => p.origin === state.mac.origin)
                const macSt = await state.bridge.macControl(
                  state.mac.control,
                  '/control/status',
                )
                macPeers = (macSt.peers || []).some(
                  (p) =>
                    String(p.origin).includes('127.0.0.1') &&
                    String(p.origin).endsWith(`:${port}`),
                )
                if (androidPeers && macPeers) break
                await page.waitForTimeout(400)
              }
              if (!androidPeers) {
                throw new Error('android did not discover mac origin')
              }
              if (!macPeers) {
                await state.bridge.macControl(state.mac.control, '/control/note-peer', {
                  peer_origin: body.origin,
                })
                macPeers = true
              }

              await state.bridge.macControl(state.mac.control, '/control/request-pair', {
                peer_origin: body.origin,
              })
              const offerDeadline = Date.now() + 15000
              let offerId = null
              while (Date.now() < offerDeadline) {
                const offers = await page.evaluate(async () => {
                  const p = window.__sepzokHostProbe
                  return p.openAppReplicaRpc('listOffers')
                })
                const list = offers.body?.offers || []
                const hitOffer =
                  list.find((o) => o.from_origin === state.mac.origin) || list[0]
                if (hitOffer?.offer_id) {
                  offerId = hitOffer.offer_id
                  break
                }
                await page.waitForTimeout(300)
              }
              if (!offerId) throw new Error('android missing incoming pair offer')
              await page.evaluate(async (id) => {
                const p = window.__sepzokHostProbe
                return p.openAppReplicaRpc('acceptPair', {
                  offer_id: id,
                  auto_connect: true,
                })
              }, offerId)

              await state.bridge.macControl(state.mac.control, '/control/align', {
                peer_origin: body.origin,
              })
              await page.evaluate(async (macOrigin) => {
                const p = window.__sepzokHostProbe
                return p.openAppReplicaRpc('alignNow', { peer_origin: macOrigin })
              }, state.mac.origin)

              // Visible end frame: home with the aligned app icon.
              await page.evaluate(async () => {
                const p = window.__sepzokHostProbe
                if (typeof p?.goHome === 'function') p.goHome()
                else if (typeof window.__sepzokGoHome === 'function') window.__sepzokGoHome()
              })
              await page.getByText(APP_NAME).first().waitFor({
                state: 'visible',
                timeout: 20_000,
              })
              // Brief dwell so screencast / still catch the icon.
              await page.waitForTimeout(800)

              state.appId = hit.id
              return {}
            } catch (err) {
              if (typeof state.dispose === 'function') state.dispose()
              throw err
            }
          },
        },
      ]),
    },
    async assert(page, _ctx, state) {
      try {
        if ((await page.getByText(APP_NAME).count()) < 1) {
          throw new Error('open-app-replica-native: aligned app missing on home')
        }
        const bag = await page.evaluate(async (appId) => {
          const p = window.__sepzokHostProbe
          return p.getAppStorage(appId)
        }, state.appId)
        if (!bag.ok) throw new Error(`getAppStorage: ${bag.error}`)
        if (bag.bag.title !== peerTitle) {
          throw new Error(`missing peer title: ${JSON.stringify(bag.bag)}`)
        }
        const macSt = await state.bridge.macControl(state.mac.control, '/control/status')
        const localOnMac = (macSt.storage || []).find(
          (r) => r.package_key === PACKAGE_KEY && r.key === 'local',
        )
        if (!localOnMac || localOnMac.value !== '本机草稿') {
          throw new Error(`mac missing local: ${JSON.stringify(macSt.storage)}`)
        }
      } finally {
        if (typeof state.dispose === 'function') state.dispose()
      }
    },
  }
}

module.exports = { openAppReplicaNativeFlow }
