// @ts-check
/**
 * Open App storage align against a real StoreCore peer (SepzokStoreHeadless),
 * same stack as DSH desktop — not Node macos-shell. Ends with the light app
 * showing the peer note title (user-visible result).
 */
const fs = require('node:fs')
const path = require('node:path')
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, waitDock } = require('../host.js')
const { startStoreCorePeer } = require('../_storeCorePeer.js')

assertKeyInBothLocales('chrome.tab.discover')
assertKeyInBothLocales('library.menu.nearby')

const PACK_PATH = path.join(__dirname, '../../../fixtures/open-app-pack.json')
const PACKAGE_KEY = 'oap.e2e.hello'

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
function openAppReplicaFlow(locale) {
  const peerNote = locale === 'en' ? 'Peer note' : '对端笔记'
  const packRaw = fs.readFileSync(PACK_PATH, 'utf8')

  return {
    id: `open-app-replica-${locale}`,
    flowId: 'open-app-replica',
    title: locale === 'en' ? 'Open App storage replica' : 'Open App 存储副本',
    articleId: 'open-app-replica',
    locale,
    auth: 'session',
    chapterTitles: {
      align: locale === 'en' ? 'Align storage' : '对齐存储',
      result: locale === 'en' ? 'See peer note' : '看到对端笔记',
    },
    stepMeta: [
      {
        stepId: 'align',
        title: locale === 'en' ? 'Align with desk peer' : '与电脑对齐存储',
        chapterId: 'align',
        articleId: 'open-app-replica',
      },
      {
        stepId: 'open-result',
        title: peerNote,
        chapterId: 'result',
        articleId: 'open-app-replica',
      },
    ],
    async prepareState(page, _session, ctx) {
      const peer = await startStoreCorePeer()
      const dispose = () => peer.dispose()
      try {
        await gotoHost(page, ctx.origin, { locale, auth: 'session' })
        await waitDock(page, locale)
        await page.waitForFunction(
          () => typeof window.__sepzokHostProbe?.importLightAppPackage === 'function',
          null,
          { timeout: 20_000 },
        )
        await peer.macControl('/control/install', {
          package: JSON.parse(packRaw),
        })
        await peer.macControl('/control/storage/set', {
          package_key: PACKAGE_KEY,
          key: 'title',
          value: peerNote,
          sync: 'linked',
        })
        return { peer, dispose, peerNote, peerBase: peer.origin, ownerToken: peer.ownerToken }
      } catch (err) {
        dispose()
        throw err
      }
    },
    steps: {
      align: defineActions([
        {
          actionId: 'import-and-align-storage',
          title: locale === 'en' ? 'Align with desk peer' : '与电脑对齐存储',
          captureStill: true,
          run: async (page, _session, state) => {
            try {
              const imported = await page.evaluate(async (text) => {
                const probe = window.__sepzokHostProbe
                if (!probe?.importLightAppPackage) {
                  return { ok: false, error: 'probe_missing' }
                }
                return probe.importLightAppPackage(text)
              }, packRaw)
              if (!imported.ok) {
                throw new Error(`import failed: ${imported.error || 'unknown'}`)
              }
              const deadline = Date.now() + 20000
              let hit = null
              while (Date.now() < deadline) {
                hit = await page.evaluate(async (packageKey) => {
                  const probe = window.__sepzokHostProbe
                  if (!probe?.findAppByPackageKey) return null
                  return probe.findAppByPackageKey(packageKey)
                }, PACKAGE_KEY)
                if (hit?.id) break
                await page.waitForTimeout(200)
              }
              if (!hit?.id) throw new Error(`${PACKAGE_KEY} not installed`)

              // Linked (non-mine) sync excludes packages still in mine share
              // (default mode=all). This-device-only unlocks stranger OAP align.
              const scoped = await page.evaluate((packageKey) => {
                const probe = window.__sepzokHostProbe
                if (!probe?.mineDevices) return { ok: false, error: 'probe_missing' }
                return probe.mineDevices('setShareScope', {
                  packageKey,
                  mode: 'none',
                })
              }, PACKAGE_KEY)
              if (!scoped?.ok) {
                throw new Error(
                  `setShareScope none: ${scoped?.error || JSON.stringify(scoped)}`,
                )
              }

              const seeded = await page.evaluate(async (appId) => {
                const probe = window.__sepzokHostProbe
                if (!probe?.replaceAppStorage) {
                  return { ok: false, error: 'probe_missing' }
                }
                return probe.replaceAppStorage(appId, { local: '本机草稿' })
              }, hit.id)
              if (!seeded.ok) throw new Error(`replaceAppStorage: ${seeded.error}`)

              const synced = await page.evaluate(
                async ({ peerBaseUrl, ownerToken, origin }) => {
                  const probe = window.__sepzokHostProbe
                  if (!probe?.syncAppStorageWithPeer) {
                    return { ok: false, error: 'probe_missing' }
                  }
                  return probe.syncAppStorageWithPeer({
                    peerBaseUrl,
                    ownerToken,
                    localBaseUrl: origin,
                  })
                },
                {
                  peerBaseUrl: state.peerBase,
                  ownerToken: state.ownerToken,
                  origin: page.url().origin,
                },
              )
              if (!synced.ok) throw new Error(`sync failed: ${synced.error}`)
              if (!synced.writtenBack || synced.writtenBack < 1) {
                throw new Error(`expected writeBack, got ${synced.writtenBack}`)
              }
              if (!synced.byPackage?.[PACKAGE_KEY]?.title) {
                throw new Error(
                  `expected peer title in byPackage; got ${JSON.stringify(synced.byPackage)}`,
                )
              }
              state.sync = synced
              state.appId = hit.id
              return {}
            } catch (err) {
              if (typeof state.dispose === 'function') state.dispose()
              throw err
            }
          },
        },
      ]),
      'open-result': defineActions([
        {
          actionId: 'open-app-see-title',
          title: peerNote,
          captureStill: true,
          run: async (page, session, state) => {
            const opened = await page.evaluate((id) => {
              const probe = window.__sepzokHostProbe
              if (!probe?.openApp) return { ok: false, error: 'probe_missing' }
              return probe.openApp(id)
            }, state.appId)
            if (!opened?.ok) {
              throw new Error(`openApp: ${JSON.stringify(opened)}`)
            }
            const frame = runAppFrame(page)
            await frame
              .getByTestId('oap-storage-title')
              .waitFor({ state: 'visible', timeout: 20_000 })
            const text = (
              (await frame.getByTestId('oap-storage-title').innerText()) || ''
            ).trim()
            if (text !== state.peerNote) {
              throw new Error(
                `open-app-replica: expected visible ${state.peerNote}, got ${text}`,
              )
            }
            await session.docClick(page, page.locator('.runner-shell').first(), {
              click: false,
              label: state.peerNote,
            })
          },
        },
      ]),
    },
    async assert(page, _ctx, state) {
      try {
        const bag = await page.evaluate(async (appId) => {
          const probe = window.__sepzokHostProbe
          if (!probe?.getAppStorage) return { ok: false, error: 'probe_missing' }
          return probe.getAppStorage(appId)
        }, state.appId)
        if (!bag.ok) throw new Error(`getAppStorage: ${bag.error}`)
        if (bag.bag.title !== state.peerNote) {
          throw new Error(`durableStore missing peer title: ${JSON.stringify(bag.bag)}`)
        }
        const peerStatus = await state.peer.macControl('/control/status')
        const peerLocal = (peerStatus.storage || []).find(
          (r) => r.package_key === PACKAGE_KEY && r.key === 'local',
        )
        if (!peerLocal || peerLocal.value !== '本机草稿') {
          throw new Error(
            `peer missing pushed local key: ${JSON.stringify(peerStatus.storage)}`,
          )
        }
      } finally {
        if (typeof state.dispose === 'function') state.dispose()
      }
    },
  }
}

module.exports = { openAppReplicaFlow }
