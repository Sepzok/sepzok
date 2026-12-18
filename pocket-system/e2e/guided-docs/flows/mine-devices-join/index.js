// @ts-check
/**
 * User result: pair a real StoreCore peer from home Linked → confirm 加入我的设备
 * confirm → device appears under mine. Settings is not the connect entry.
 */
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, waitDock } = require('../host.js')
const { startStoreCorePeer } = require('../_storeCorePeer.js')

const FLOW_KEYS = [
  'settings.mineDevices.confirmJoin',
  'settings.mineDevices.confirmTitle',
  'settings.mineDevices.confirmBody',
  'settings.mineDevices.syncBoundary',
  'settings.mineDevices.markMine',
  'chrome.home.connectOther',
  'chrome.home.scopeMine',
]
for (const key of FLOW_KEYS) assertKeyInBothLocales(key)

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function openConnectSheet(page, locale) {
  const connectOther = hostCopy(locale, 'chrome.home.connectOther')
  await page.getByTestId('home-device-menu-trigger').click()
  const connectBtn = page
    .getByTestId('home-device-connect-other')
    .or(page.getByText(connectOther, { exact: true }).first())
  await connectBtn.first().click()
  await page
    .getByTestId('linked-device-sheet')
    .or(page.getByTestId('linked-home-panel'))
    .first()
    .waitFor({ state: 'visible', timeout: 20_000 })
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function mineDevicesJoinFlow(locale) {
  const title =
    locale === 'en' ? 'Add second device as mine' : '第二台加入我的设备'
  const confirmLabel = hostCopy(locale, 'settings.mineDevices.confirmJoin')
  const markMine = hostCopy(locale, 'settings.mineDevices.markMine')
  const deskName = locale === 'en' ? 'Study computer' : '书房的电脑'
  const scopeMine = hostCopy(locale, 'chrome.home.scopeMine')

  return {
    id: `mine-devices-join-${locale}`,
    flowId: 'mine-devices-join',
    title,
    locale,
    auth: 'session',
    chapterTitles: {
      join: locale === 'en' ? 'Join' : '加入',
    },
    stepMeta: [
      {
        stepId: 'pair-home',
        title:
          locale === 'en' ? 'Pair from Linked home' : '首页互联配对',
        chapterId: 'join',
      },
      {
        stepId: 'confirm-mine',
        title: confirmLabel,
        chapterId: 'join',
      },
      {
        stepId: 'mine-result',
        title: scopeMine,
        chapterId: 'join',
      },
    ],
    async prepareState(page, _session, ctx) {
      const peer = await startStoreCorePeer()
      const dispose = () => peer.dispose()
      try {
        await gotoHost(page, ctx.origin, { locale, auth: 'session' })
        await waitDock(page, locale)
        await page.waitForFunction(
          () => typeof window.__sepzokHostProbe?.mineDevices === 'function',
          null,
          { timeout: 20_000 },
        )
        await page.evaluate(async () => {
          const probe = window.__sepzokHostProbe
          const local = probe.mineDevices('ensureLocal', { name: '手机' })
          const localId = String(local?.device?.deviceId || '').trim()
          const listed = probe.mineDevices('listMine')
          for (const d of listed?.devices || []) {
            const id = String(d?.deviceId || '').trim()
            if (!id || id === localId) continue
            probe.mineDevices('remove', { deviceId: id })
          }
          for (const d of probe.mineDevices('listPending')?.devices || []) {
            const id = String(d?.deviceId || '').trim()
            if (id) probe.mineDevices('cancelPending', { deviceId: id })
          }
          // Drop leftover replica peers so mark-mine / pair rows stay unique.
          try {
            const nb = await import('/plugins/node-nearby/web/nativeBridge.ts')
            if (typeof nb.probeWebReplicaSidecar === 'function') {
              await nb.probeWebReplicaSidecar()
            }
            const st = nb.fetchReplicaStatus?.() || { peers: [] }
            for (const p of st.peers || []) {
              const origin = String(p?.origin || '')
                .trim()
                .replace(/\/+$/, '')
              if (!origin) continue
              try {
                nb.forgetReplicaPeer(origin)
              } catch {
                /* web sidecar may lag plugin; pair path uses this peer only */
              }
            }
          } catch {
            /* */
          }
        })
        const peerDeviceId =
          peer.anonymousId || peer.origin.replace(/^https?:\/\//, '')
        return {
          peer,
          dispose,
          deskName,
          hostOrigin: ctx.origin,
          peerOrigin: peer.origin,
          peerDeviceId,
          peerAnonymousId: peer.anonymousId,
          peerShortCode: peer.shortCode,
          markMine,
        }
      } catch (err) {
        dispose()
        throw err
      }
    },
    steps: {
      'pair-home': defineActions([
        {
          actionId: 'pair-storecore',
          type: 'custom',
          title:
            locale === 'en' ? 'Pair from Linked home' : '首页互联配对',
          captureStill: true,
          run: async (page, session, state) => {
            // Register peer then use product Connect (sets pendingOrigin → justPaired).
            const noted = await page.evaluate(
              async ({ origin, anon, shortCode }) => {
                const nb = await import(
                  '/plugins/node-nearby/web/nativeBridge.ts'
                )
                if (typeof nb.probeWebReplicaSidecar === 'function') {
                  await nb.probeWebReplicaSidecar()
                }
                if (!nb.isOpenAppReplicaAvailable()) {
                  return { ok: false, error: 'replica unavailable' }
                }
                nb.noteReplicaPeer({
                  peerOrigin: origin,
                  anonymousId: anon || undefined,
                  shortCode: shortCode || undefined,
                })
                return { ok: true }
              },
              {
                origin: state.peerOrigin,
                anon: state.peerAnonymousId,
                shortCode: state.peerShortCode,
              },
            )
            if (!noted?.ok) {
              throw new Error(
                `mine-devices-join: notePeer ${JSON.stringify(noted)}`,
              )
            }
            await openConnectSheet(page, locale)
            // Prefer this run's short code / anon id so leftover peers don't steal the click.
            let peerRow = page.getByTestId('linked-peer-code')
            const tip = String(
              state.peerShortCode || state.peerAnonymousId || '',
            ).trim()
            if (tip) {
              const filtered = peerRow.filter({ hasText: tip })
              if (await filtered.count()) peerRow = filtered
            }
            peerRow = peerRow.first()
            await peerRow.waitFor({ state: 'visible', timeout: 20_000 })
            await session.docClick(page, peerRow, {
              label: locale === 'en' ? 'Connect desk peer' : '连接电脑',
            })
            // Wait for offer on StoreCore, then accept (same as second-device allow).
            let offerId = ''
            for (let i = 0; i < 40; i++) {
              const status = await state.peer.macControl('/control/status')
              const offer = (status.incoming_offers || [])[0]
              if (offer?.offer_id) {
                offerId = offer.offer_id
                break
              }
              await page.waitForTimeout(250)
            }
            if (!offerId) {
              throw new Error('mine-devices-join: no incoming pair offer')
            }
            await state.peer.macControl('/control/accept-pair', {
              offer_id: offerId,
            })
            await page.waitForFunction(
              async (origin) => {
                const nb = await import(
                  '/plugins/node-nearby/web/nativeBridge.ts'
                )
                const st = nb.fetchReplicaStatus()
                return (st.peers || []).some(
                  (p) =>
                    String(p.origin || '').replace(/\/+$/, '') === origin &&
                    p.paired,
                )
              },
              state.peerOrigin,
              { timeout: 30_000 },
            )
            // justPaired closes sheet and opens mine confirm.
            await page
              .getByTestId('mine-join-confirm-modal')
              .waitFor({ state: 'visible', timeout: 20_000 })
          },
        },
      ]),
      'confirm-mine': defineActions([
        {
          actionId: 'fill-join-name',
          type: 'custom',
          title: confirmLabel,
          captureStill: true,
          run: async (page, session, state) => {
            const modal = page.getByTestId('mine-join-confirm-modal')
            if (!(await modal.isVisible().catch(() => false))) {
              await openConnectSheet(page, locale)
              const mark = page.getByTestId(
                `mine-mark-mine-${state.peerDeviceId}`,
              )
              await mark.waitFor({ state: 'visible', timeout: 15_000 })
              await session.docClick(page, mark)
            }
            await modal.waitFor({ state: 'visible', timeout: 15_000 })
            const body = hostCopy(locale, 'settings.mineDevices.confirmBody')
            const boundary = hostCopy(
              locale,
              'settings.mineDevices.syncBoundary',
            )
            const safety = await page
              .getByTestId('mine-join-confirm-body')
              .innerText()
            if (safety.trim() !== body) {
              throw new Error('mine-devices-join: safety body mismatch')
            }
            const syncText = await page
              .getByTestId('mine-join-sync-boundary')
              .innerText()
            if (syncText.trim() !== boundary) {
              throw new Error('mine-devices-join: sync boundary missing')
            }
            const nameField = page.getByTestId('mine-join-confirm-name')
            await nameField.fill(state.deskName)
            await session.docClick(page, nameField, {
              click: false,
              label: state.deskName,
            })
          },
        },
        {
          actionId: 'submit-join',
          type: 'custom',
          title: confirmLabel,
          captureStill: false,
          run: async (page, session, state) => {
            const modal = page.getByTestId('mine-join-confirm-modal')
            const confirmBtn = page.getByTestId('mine-join-confirm-submit')
            await session.docClick(page, confirmBtn)
            for (let i = 0; i < 25; i++) {
              const st = await state.peer.macControl('/control/status')
              for (const claim of st.incoming_mine_claims || []) {
                await state.peer.macControl('/control/accept-mine-claim', {
                  claim_id: claim.claim_id,
                })
              }
              const inMine = await page.evaluate(
                ({ origin, deviceId }) => {
                  const probe = window.__sepzokHostProbe
                  const devices = probe.mineDevices('listMine')?.devices || []
                  const norm = (o) => String(o || '').replace(/\/+$/, '')
                  return devices.some(
                    (d) =>
                      String(d?.deviceId || '') === deviceId ||
                      norm(d?.origin) === norm(origin),
                  )
                },
                {
                  origin: state.peerOrigin,
                  deviceId: state.peerDeviceId,
                },
              )
              if (inMine) break
              await page.waitForTimeout(400)
            }
            await modal
              .waitFor({ state: 'hidden', timeout: 20_000 })
              .catch(() => {})
          },
        },
      ]),
      'mine-result': defineActions([
        {
          actionId: 'see-mine-device',
          type: 'custom',
          title: scopeMine,
          captureStill: true,
          run: async (page, session, state) => {
            // Switch home scope to mine and show the named device.
            await page.evaluate(() => {
              try {
                localStorage.setItem(
                  'sepzok.homeScope.v1',
                  JSON.stringify({ scope: 'mine' }),
                )
              } catch {
                /* */
              }
            })
            const origin = String(state.hostOrigin || '').trim()
            if (!origin) throw new Error('mine-devices-join: missing hostOrigin')
            await gotoHost(page, origin, {
              locale,
              auth: 'session',
            })
            await waitDock(page, locale)
            const trigger = page.getByTestId('home-device-menu-trigger')
            await trigger.click()
            const mineTab = page
              .getByTestId('home-scope-mine')
              .or(page.getByText(scopeMine, { exact: true }).first())
            if (await mineTab.count()) {
              await session.docClick(page, mineTab.first())
            }
            const nameHit = page.getByText(state.deskName, { exact: false })
            await nameHit.first().waitFor({ state: 'visible', timeout: 20_000 })
            await session.docClick(page, nameHit.first(), {
              click: false,
              label: state.deskName,
            })
          },
        },
      ]),
    },
    async assert(_page, _ctx, state) {
      if (typeof state?.dispose === 'function') state.dispose()
    },
  }
}

module.exports = { mineDevicesJoinFlow }
