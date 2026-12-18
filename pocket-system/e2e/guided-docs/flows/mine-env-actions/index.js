// @ts-check
/**
 * E3 mine capability mesh (W1): merge mine peer actions into list;
 * invoke returns ack queued; other-circle peers stay out of the graph.
 * Stills for third-party review; no chapter video in this wave.
 */
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { openMineCircle } = require('../../settingsDevices.js')
const { defineActions } = require('../_util.js')
const { gotoHost, tab, waitDock } = require('../host.js')

const FLOW_KEYS = [
  'settings.hub.deviceConnections',
  'settings.mineDevices.title',
]
for (const key of FLOW_KEYS) assertKeyInBothLocales(key)

const PEER_ORIGIN = 'http://192.168.9.9:8765'
const OTHER_ORIGIN = 'http://192.168.9.8:8765'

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
function mineEnvActionsFlow(locale) {
  const title =
    locale === 'en'
      ? 'Mine device actions across environments'
      : '我的设备跨环境动作'
  const deskName = locale === 'en' ? 'Study computer' : '书房的电脑'

  return {
    id: `mine-env-actions-${locale}`,
    flowId: 'mine-env-actions',
    title,
    locale,
    auth: 'session',
    chapterTitles: {
      merge: locale === 'en' ? 'Catalog merge' : '目录合并',
      invoke: locale === 'en' ? 'Invoke ack' : '调用回执',
    },
    stepMeta: [
      {
        stepId: 'seed-mine',
        title: hostCopy(locale, 'settings.mineDevices.title'),
        chapterId: 'merge',
      },
      {
        stepId: 'list-merged',
        title: locale === 'en' ? 'Merged capabilities' : '合并后的能力',
        chapterId: 'merge',
      },
      {
        stepId: 'invoke-ack',
        title: locale === 'en' ? 'Peer invoke ack' : '对端调用回执',
        chapterId: 'invoke',
      },
      {
        stepId: 'reject-other',
        title: locale === 'en' ? 'Other peer rejected' : '他人设备被拒绝',
        chapterId: 'invoke',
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
      await page.evaluate(
        async ({ peerOrigin, otherOrigin, deskName: name }) => {
          const probe = window.__sepzokHostProbe
          await probe.mineEnv('resetHooks')
          probe.mineDevices('ensureLocal', { name: '手机' })
          probe.mineDevices('join', {
            deviceId: 'desk_env_e2e',
            name,
            origin: peerOrigin,
          })
          probe.mineDevices('noteOther', {
            deviceId: 'stranger_env_e2e',
            name: '别人',
            origin: otherOrigin,
          })
          await probe.mineEnv('seedPeerCatalog', {
            origin: peerOrigin,
            packageKey: 'peer.todo',
            name: '对端待办',
            actions: ['add'],
          })
          await probe.mineEnv('seedPeerCatalog', {
            origin: otherOrigin,
            packageKey: 'evil.app',
            name: '不该出现',
            actions: ['leak'],
          })
        },
        { peerOrigin: PEER_ORIGIN, otherOrigin: OTHER_ORIGIN, deskName },
      )
      await openDeviceConnections(page, locale)
      return { deskName }
    },
    steps: {
      'seed-mine': defineActions([
        {
          actionId: 'mine-panel',
          type: 'custom',
          title: hostCopy(locale, 'settings.mineDevices.title'),
          captureStill: true,
          async run(page) {
            await page
              .getByTestId('settings-plugin-node-mine')
              .waitFor({ state: 'visible' })
            const mine = await page.evaluate(() =>
              window.__sepzokHostProbe.mineDevices('listMine'),
            )
            if (!mine?.ok) throw new Error('listMine failed')
            const devices = mine.devices || []
            if (!devices.some((d) => d.deviceId === 'desk_env_e2e')) {
              throw new Error('mine-env-actions: desk not in mine circle')
            }
            if (devices.some((d) => d.deviceId === 'stranger_env_e2e')) {
              throw new Error('mine-env-actions: stranger must not be mine')
            }
            await page.evaluate(() => {
              let el = document.querySelector('[data-testid="mine-e3-seed-banner"]')
              if (!el) {
                el = document.createElement('div')
                el.setAttribute('data-testid', 'mine-e3-seed-banner')
                el.style.cssText =
                  'position:fixed;inset:auto 12px 96px 12px;z-index:99999;padding:12px 16px;border-radius:12px;background:#333;color:#fff;font-size:16px;'
                document.body.appendChild(el)
              }
              el.textContent = '我的设备名单已就绪'
            })
          },
        },
      ]),
      'list-merged': defineActions([
        {
          actionId: 'merged-caps',
          type: 'custom',
          title: locale === 'en' ? 'Merged capabilities' : '合并后的能力',
          captureStill: true,
          async run(page) {
            const listed = await page.evaluate(() =>
              window.__sepzokHostProbe.mineEnv('listMerged'),
            )
            if (!listed?.ok) {
              throw new Error(`listMerged: ${listed?.error || 'fail'}`)
            }
            const rows = listed.rows || []
            const peerAdd = rows.find(
              (r) =>
                String(r.envId || '').includes('192.168.9.9') &&
                r.name === 'add',
            )
            if (!peerAdd) {
              throw new Error('mine peer action add missing from merge')
            }
            if (rows.some((r) => r.name === 'leak')) {
              throw new Error('other-circle leak action must not merge')
            }
            await page.evaluate((n) => {
              let el = document.querySelector('[data-testid="mine-e3-merge-banner"]')
              if (!el) {
                el = document.createElement('div')
                el.setAttribute('data-testid', 'mine-e3-merge-banner')
                el.style.cssText =
                  'position:fixed;inset:auto 12px 96px 12px;z-index:99999;padding:12px 16px;border-radius:12px;background:#06c;color:#fff;font-size:16px;'
                document.body.appendChild(el)
              }
              el.textContent = `已合并对端动作：${n} 条`
            }, rows.length)
          },
        },
      ]),
      'invoke-ack': defineActions([
        {
          actionId: 'peer-ack',
          type: 'custom',
          title: locale === 'en' ? 'Peer invoke ack' : '对端调用回执',
          captureStill: true,
          async run(page) {
            const res = await page.evaluate((envId) =>
              window.__sepzokHostProbe.mineEnv('invokePeer', {
                envId,
                packageKey: 'peer.todo',
                actionOrPortId: 'add',
                payload: { text: 'e2e' },
              }),
              `peer:${PEER_ORIGIN}`,
            )
            if (!res?.ok) throw new Error(`invokePeer: ${res?.error || 'fail'}`)
            const result = res.result
            if (!result || result.ack !== 'queued' || result.kind !== 'peer') {
              throw new Error(
                `expected ack queued, got ${JSON.stringify(result)}`,
              )
            }
            if (!res.invoked) {
              throw new Error('peer invoke hook was not called')
            }
            await page.evaluate(() => {
              let el = document.querySelector('[data-testid="mine-e3-ack-banner"]')
              if (!el) {
                el = document.createElement('div')
                el.setAttribute('data-testid', 'mine-e3-ack-banner')
                el.style.cssText =
                  'position:fixed;inset:auto 12px 96px 12px;z-index:99999;padding:12px 16px;border-radius:12px;background:#0b5;color:#fff;font-size:16px;'
                document.body.appendChild(el)
              }
              el.textContent = '对端调用已入队（ack: queued）'
            })
          },
        },
      ]),
      'reject-other': defineActions([
        {
          actionId: 'reject-other',
          type: 'custom',
          title: locale === 'en' ? 'Other peer rejected' : '他人设备被拒绝',
          captureStill: true,
          async run(page) {
            const res = await page.evaluate((envId) =>
              window.__sepzokHostProbe.mineEnv('invokePeer', {
                envId,
                packageKey: 'evil.app',
                actionOrPortId: 'leak',
              }),
              `peer:${OTHER_ORIGIN}`,
            )
            if (res?.ok) {
              throw new Error('other peer invoke must fail')
            }
            const err = String(res?.error || '')
            if (!/我的设备|peer_not_mine|mine/i.test(err)) {
              throw new Error(`unexpected reject: ${err}`)
            }
            await page.evaluate(() => {
              let el = document.querySelector('[data-testid="mine-e3-reject-banner"]')
              if (!el) {
                el = document.createElement('div')
                el.setAttribute('data-testid', 'mine-e3-reject-banner')
                el.style.cssText =
                  'position:fixed;inset:auto 12px 96px 12px;z-index:99999;padding:12px 16px;border-radius:12px;background:#a33;color:#fff;font-size:16px;'
                document.body.appendChild(el)
              }
              el.textContent = '他人设备调用已拒绝'
            })
          },
        },
      ]),
    },
  }
}

module.exports = { mineEnvActionsFlow }
