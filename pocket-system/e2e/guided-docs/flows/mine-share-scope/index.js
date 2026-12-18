// @ts-check
/**
 * Mine share scope: open real home ActionSheet → share picker Modal,
 * assert default-all + this-device-only via UI, then mineSpaceOnly sync
 * against a live Open App peer (export when all, blocked when none).
 */
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, waitDock } = require('../host.js')
const { startStoreCorePeer } = require('../_storeCorePeer.js')

assertKeyInBothLocales('chrome.home.shareToMineNodes')
assertKeyInBothLocales('chrome.home.shareToMineNodesTitle')
assertKeyInBothLocales('chrome.home.shareToMineNodesNone')
assertKeyInBothLocales('chrome.home.shareToMineNodesAll')
assertKeyInBothLocales('chrome.home.shareToMineNodesConfirm')
assertKeyInBothLocales('library.apps.open')

const PEER_DEVICE_ID = 'e2e_share_desk'
const PERF_APP_ID = 'perf-chat-000'

/**
 * Prefer seeded perf-chat-* icon so packageKey === id; else first on-screen hit.
 * @param {import('playwright').Page} page
 * @param {string} [preferAppId]
 */
async function openHomeAppSheet(page, preferAppId = PERF_APP_ID) {
  // Product path: 选项 → 管理应用 enters home manage; tapping an icon opens its sheet.
  const done = page
    .getByTestId('home-manage-done')
    .or(page.getByTestId('library-apps-done'))
  if (!(await done.first().isVisible().catch(() => false))) {
    await page.getByTestId('home-chat-dock-options').click()
    await page.getByTestId('home-chat-dock-manage').click()
    await page.getByTestId('home-manage-done').waitFor({ state: 'visible', timeout: 8_000 })
  }
  const iconSel = '.in-use-home.is-home-manage .apps-icon-hit, .library-apps-body .apps-icon-hit'
  await page.locator(iconSel).first().waitFor({ state: 'visible', timeout: 10_000 })
  await page
    .waitForFunction(
      (sel) => {
        const vw = innerWidth
        return [...document.querySelectorAll(sel)].some((n) => {
          const r = n.getBoundingClientRect()
          return r.width > 8 && r.left >= 0 && r.right <= vw
        })
      },
      iconSel,
      { timeout: 8_000 },
    )
    .catch(() => {})
  // Pager pages stay mounted; tap the preferred icon, else the first one on screen.
  const appId = String(
    (await page.evaluate((prefer) => {
      const hits = [
        ...document.querySelectorAll(
          '.in-use-home.is-home-manage .apps-icon-hit, .library-apps-body .apps-icon-hit',
        ),
      ]
      const vw = window.innerWidth
      const vh = window.innerHeight
      const onScreen = hits.filter((node) => {
        if (!node.closest('[data-app-id]')) return false
        const r = node.getBoundingClientRect()
        return (
          r.width > 8 &&
          r.height > 8 &&
          r.left >= 0 &&
          r.top >= 0 &&
          r.right <= vw &&
          r.bottom <= vh
        )
      })
      const el =
        onScreen.find(
          (node) => node.closest('[data-app-id]')?.getAttribute('data-app-id') === prefer,
        ) || onScreen[0]
      if (!(el instanceof HTMLElement)) return ''
      const id = el.closest('[data-app-id]')?.getAttribute('data-app-id') || ''
      el.click()
      return id
    }, preferAppId)) || '',
  ).trim()
  if (!appId) throw new Error('mine-share-scope: no on-screen app icon on the apps page')
  const sheet = page.locator('.action-sheet').filter({ visible: true }).first()
  await sheet.waitFor({ state: 'visible', timeout: 8_000 })
  return { sheet, appId }
}

/** The share-to-mine row lives in the sheet's 分享 submenu. */
async function clickShareMineItem(page, sheet, shareMenu) {
  const submenu = sheet.locator('[data-submenu="share"]').filter({ visible: true }).first()
  if (await submenu.count()) await submenu.click()
  await page
    .locator('.action-sheet')
    .filter({ visible: true })
    .first()
    .locator('.action-sheet-item, button, [role="button"]')
    .filter({ hasText: shareMenu })
    .filter({ visible: true })
    .first()
    .click()
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function mineShareScopeFlow(locale) {
  // Per-run key: the product owner keeps rows from earlier runs, which must not count as leaks.
  const probeKey = `shareProbe${Date.now().toString(36)}`
  const shareTitle = hostCopy(locale, 'chrome.home.shareToMineNodesTitle')
  const shareMenu = hostCopy(locale, 'chrome.home.shareToMineNodes')
  const thisOnly = hostCopy(locale, 'chrome.home.shareToMineNodesNone')
  const allNodes = hostCopy(locale, 'chrome.home.shareToMineNodesAll')
  const confirmLabel = hostCopy(locale, 'chrome.home.shareToMineNodesConfirm')
  const openLabel = hostCopy(locale, 'library.apps.open')

  return {
    id: `mine-share-scope-${locale}`,
    flowId: 'mine-share-scope',
    title: locale === 'en' ? 'App share scope' : '应用共享范围',
    locale,
    auth: 'session',
    chapterTitles: {
      default: locale === 'en' ? 'Default all nodes' : '默认全部节点',
      picker: locale === 'en' ? 'Share picker' : '共享面板',
      local: locale === 'en' ? 'This device only' : '仅本机',
      sync: locale === 'en' ? 'Mine sync' : '节点同步',
    },
    stepMeta: [
      {
        stepId: 'default-all',
        title: locale === 'en' ? 'Default exportable' : '默认可导出',
        chapterId: 'default',
      },
      {
        stepId: 'open-picker',
        title: shareTitle,
        chapterId: 'picker',
      },
      {
        stepId: 'this-only',
        title: thisOnly,
        chapterId: 'local',
      },
      {
        stepId: 'peer-sync',
        title: locale === 'en' ? 'Sync respects scope' : '同步遵守范围',
        chapterId: 'sync',
      },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await page.waitForFunction(
        () => typeof window['__sepzokHostProbe']?.mineDevices === 'function',
        null,
        { timeout: 20_000 },
      )
      const peer = await startStoreCorePeer()
      const packageKey = await page.evaluate(
        async ({ peerOrigin, peerId }) => {
          const probe = window['__sepzokHostProbe']
          await probe.seedCatalog(3)
          const id = 'perf-chat-000'
          probe.mineDevices('ensureLocal', { name: '本机' })
          // Drop stale peer (prior runs often joined without origin → picker empty).
          probe.mineDevices('remove', { deviceId: peerId })
          // Origin required so listMineHomePeerDevices + picker peers show.
          const joined = probe.mineDevices('join', {
            deviceId: peerId,
            name: '书房的电脑',
            suggestedName: '电脑',
            origin: peerOrigin,
          })
          if (!joined?.ok) {
            throw new Error(`mine join failed: ${JSON.stringify(joined)}`)
          }
          probe.mineDevices('setShareScope', { packageKey: id, mode: 'all' })
          return id
        },
        { peerOrigin: peer.origin, peerId: PEER_DEVICE_ID },
      )
      // Package push needs a real pairing between the owner and the peer.
      await page.evaluate(async (origin) => {
        const nb = await import('/plugins/node-nearby/web/nativeBridge.ts')
        await nb.probeWebReplicaSidecar()
        await nb.noteReplicaPeer({ peerOrigin: origin })
        await nb.requestReplicaPair(origin)
      }, peer.origin)
      let offerId = ''
      for (let i = 0; i < 40 && !offerId; i++) {
        const status = await peer.macControl('/control/status')
        offerId = (status.incoming_offers || [])[0]?.offer_id || ''
        if (!offerId) await page.waitForTimeout(250)
      }
      if (!offerId) throw new Error('mine-share-scope: no incoming pair offer')
      await peer.macControl('/control/accept-pair', { offer_id: offerId })
      await page.evaluate(async () => {
        const probe = window['__sepzokHostProbe']
        if (typeof probe?.goHome === 'function') await probe.goHome()
        else if (typeof probe?.enterHome === 'function') await probe.enterHome()
      })
      await page
        .locator(
          `.in-use-home [data-app-id="${packageKey}"], .in-use-home .apps-icon-hit`,
        )
        .first()
        .waitFor({ state: 'visible', timeout: 20_000 })
      return {
        packageKey,
        peer,
        dispose: () => peer.dispose(),
      }
    },
    steps: {
      'default-all': defineActions([
        {
          actionId: 'assert-default-all',
          type: 'custom',
          title: locale === 'en' ? 'Default exportable' : '默认可导出',
          captureStill: true,
          run: async (page, session, state) => {
            const packageKey = String(
              state?.packageKey || PERF_APP_ID,
            ).trim()
            const res = await page.evaluate(
              ({ pk, peerId }) => {
                const probe = window['__sepzokHostProbe']
                const scope = probe.mineDevices('getShareScope', {
                  packageKey: pk,
                })
                const may = probe.mineDevices('mayExport', { packageKey: pk })
                const mayPeer = probe.mineDevices('mayExport', {
                  packageKey: pk,
                  peerDeviceId: peerId,
                })
                return { scope, may, mayPeer }
              },
              { pk: packageKey, peerId: PEER_DEVICE_ID },
            )
            if (!res?.scope?.ok || res.scope.scope?.mode !== 'all') {
              throw new Error(
                `expected default mode all, got ${JSON.stringify(res?.scope)}`,
              )
            }
            if (!res?.may?.ok || res.may.mayExport !== true) {
              throw new Error(
                `expected mayExport true, got ${JSON.stringify(res?.may)}`,
              )
            }
            if (!res?.mayPeer?.ok || res.mayPeer.mayExport !== true) {
              throw new Error(
                `expected mayExport to peer true, got ${JSON.stringify(res?.mayPeer)}`,
              )
            }
            const home = page
              .locator('.in-use-home .apps-icon-hit')
              .filter({ visible: true })
              .first()
            await home.waitFor({ state: 'visible', timeout: 8_000 })
            return session.docClick(page, home, {
              click: false,
              label: locale === 'en' ? 'Home with apps' : '首页应用',
            })
          },
        },
      ]),
      'open-picker': defineActions([
        {
          actionId: 'open-share-picker',
          type: 'custom',
          title: shareTitle,
          captureStill: true,
          run: async (page, session, state) => {
            const prefer = String(state?.packageKey || PERF_APP_ID).trim()
            const { sheet, appId } = await openHomeAppSheet(page, prefer)
            if (appId && state && typeof state === 'object') {
              state.openedAppId = appId
            }
            await sheet
              .getByText(openLabel, { exact: true })
              .filter({ visible: true })
              .first()
              .waitFor({ state: 'visible', timeout: 8_000 })
            await clickShareMineItem(page, sheet, shareMenu)
            const picker = page.getByTestId('mine-share-scope')
            await picker.waitFor({ state: 'visible', timeout: 10_000 })
            await page
              .getByRole('button', { name: allNodes, exact: true })
              .waitFor({ state: 'visible', timeout: 8_000 })
            await page
              .getByRole('button', { name: thisOnly, exact: true })
              .waitFor({ state: 'visible', timeout: 8_000 })
            // Peer chip must appear when join carried an origin.
            await picker
              .locator('.mine-share-scope-peers .mine-share-scope-option')
              .first()
              .waitFor({ state: 'visible', timeout: 8_000 })
            return session.docClick(page, picker, {
              click: false,
              label: shareTitle,
            })
          },
        },
      ]),
      'this-only': defineActions([
        {
          actionId: 'select-this-only',
          type: 'custom',
          title: thisOnly,
          captureStill: true,
          run: async (page, session, state) => {
            const prefer = String(state?.packageKey || PERF_APP_ID).trim()
            const picker = page.getByTestId('mine-share-scope')
            if (!(await picker.isVisible().catch(() => false))) {
              const opened = await openHomeAppSheet(page, prefer)
              await clickShareMineItem(page, opened.sheet, shareMenu)
              await picker.waitFor({ state: 'visible', timeout: 10_000 })
            }
            const packageKey = String(
              (await picker.getAttribute('data-package-key')) || prefer,
            ).trim()
            if (!packageKey) {
              throw new Error(
                'mine-share-scope: missing data-package-key on picker',
              )
            }
            if (state && typeof state === 'object') {
              state.resolvedPackageKey = packageKey
            }
            await page
              .getByRole('button', { name: thisOnly, exact: true })
              .click()
            const selected = picker
              .locator('.mine-share-scope-option.is-on')
              .filter({ hasText: thisOnly })
            await selected.waitFor({ state: 'visible', timeout: 5_000 })
            return session.docClick(page, selected, {
              click: false,
              label: thisOnly,
            })
          },
        },
        {
          actionId: 'confirm-this-only',
          type: 'custom',
          title: confirmLabel,
          captureStill: false,
          run: async (page, _session, state) => {
            const packageKey = String(
              state?.resolvedPackageKey ||
                state?.packageKey ||
                PERF_APP_ID,
            ).trim()
            const picker = page.getByTestId('mine-share-scope')
            await page
              .locator('.modal')
              .getByRole('button', { name: confirmLabel, exact: true })
              .click()
            await picker.waitFor({ state: 'hidden', timeout: 10_000 })
            const res = await page.evaluate(
              ({ pk, peerId }) => {
                const probe = window['__sepzokHostProbe']
                const scope = probe.mineDevices('getShareScope', {
                  packageKey: pk,
                })
                const may = probe.mineDevices('mayExport', { packageKey: pk })
                const mayPeer = probe.mineDevices('mayExport', {
                  packageKey: pk,
                  peerDeviceId: peerId,
                })
                return { scope, may, mayPeer }
              },
              { pk: packageKey, peerId: PEER_DEVICE_ID },
            )
            if (!res?.scope?.ok || res.scope.scope?.mode !== 'none') {
              throw new Error(
                `expected mode none after UI for ${packageKey}, got ${JSON.stringify(res?.scope)}`,
              )
            }
            if (!res?.may?.ok || res.may.mayExport !== false) {
              throw new Error(
                `expected mayExport false, got ${JSON.stringify(res?.may)}`,
              )
            }
            if (!res?.mayPeer?.ok || res.mayPeer.mayExport !== false) {
              throw new Error(
                `expected mayExport to peer false, got ${JSON.stringify(res?.mayPeer)}`,
              )
            }
          },
        },
      ]),
      'peer-sync': defineActions([
        {
          actionId: 'sync-blocked-then-allowed',
          type: 'custom',
          title: locale === 'en' ? 'Sync respects scope' : '同步遵守范围',
          captureStill: true,
          run: async (page, session, state) => {
            const packageKey = String(
              state?.resolvedPackageKey ||
                state?.packageKey ||
                PERF_APP_ID,
            ).trim()
            const peer = state?.peer
            if (!peer?.origin || !peer?.ownerToken) {
              throw new Error('mine-share-scope: StoreCore peer missing')
            }
            // Seed durable bag on the scoped app.
            const appHit = await page.evaluate(async ({ pk, key }) => {
              const probe = window['__sepzokHostProbe']
              const hit = await probe.findAppByPackageKey(pk)
              if (!hit?.id) return { ok: false, error: 'app missing' }
              const replaced = await probe.replaceAppStorage(hit.id, {
                [key]: `mine-share-${Date.now()}`,
              })
              return { ok: replaced.ok !== false, id: hit.id, error: replaced.error }
            }, { pk: packageKey, key: probeKey })
            if (!appHit?.ok) {
              throw new Error(
                `replaceAppStorage failed: ${appHit?.error || 'unknown'}`,
              )
            }
            // Scope still none → mineSpaceOnly must not push this package.
            const blocked = await page.evaluate(
              async ({ peerBaseUrl, ownerToken, origin, peerDeviceId, pk }) => {
                const probe = window['__sepzokHostProbe']
                const synced = await probe.syncAppStorageWithPeer({
                  peerBaseUrl,
                  ownerToken,
                  localBaseUrl: origin,
                  mineSpaceOnly: true,
                  peerDeviceId,
                })
                return { synced, pk }
              },
              {
                peerBaseUrl: peer.origin,
                ownerToken: peer.ownerToken,
                origin: page.url().origin,
                peerDeviceId: PEER_DEVICE_ID,
                pk: packageKey,
              },
            )
            if (!blocked?.synced?.ok) {
              throw new Error(
                `blocked sync failed: ${JSON.stringify(blocked?.synced)}`,
              )
            }
            const peerStatusBlocked = await peer.macControl('/control/status')
            const leaked = (peerStatusBlocked.storage || []).find(
              (r) =>
                r.package_key === packageKey && r.key === probeKey,
            )
            if (leaked) {
              throw new Error(
                `scope none still exported shareProbe: ${JSON.stringify(leaked)}`,
              )
            }
            // Restore default-all and sync — peer must receive shareProbe.
            await page.evaluate((pk) => {
              window['__sepzokHostProbe'].mineDevices('setShareScope', {
                packageKey: pk,
                mode: 'all',
              })
            }, packageKey)
            const allowed = await page.evaluate(
              async ({ peerBaseUrl, ownerToken, origin, peerDeviceId }) => {
                const probe = window['__sepzokHostProbe']
                return probe.syncAppStorageWithPeer({
                  peerBaseUrl,
                  ownerToken,
                  localBaseUrl: origin,
                  mineSpaceOnly: true,
                  peerDeviceId,
                })
              },
              {
                peerBaseUrl: peer.origin,
                ownerToken: peer.ownerToken,
                origin: page.url().origin,
                peerDeviceId: PEER_DEVICE_ID,
              },
            )
            if (!allowed?.ok) {
              throw new Error(`allowed sync failed: ${JSON.stringify(allowed)}`)
            }
            if (!(allowed.exported >= 1)) {
              throw new Error(
                `expected exported>=1 after all, got ${allowed.exported}`,
              )
            }
            const peerStatus = await peer.macControl('/control/status')
            const pushed = (peerStatus.storage || []).find(
              (r) =>
                r.package_key === packageKey && r.key === probeKey,
            )
            if (!pushed?.value) {
              throw new Error(
                `peer missing shareProbe after all: ${JSON.stringify(peerStatus.storage?.slice?.(0, 8))}`,
              )
            }
            // The app package itself (not only its storage bag) must land on the peer.
            const pushedPack = await page.evaluate(
              (origin) => window['__sepzokHostProbe'].pushMinePackages(origin),
              peer.origin,
            )
            if (!pushedPack?.ok || !(pushedPack.pushed >= 1)) {
              throw new Error(
                `package push failed: ${JSON.stringify(pushedPack)}`,
              )
            }
            const catalogRes = await fetch(`${peer.origin}/v1/replica/catalog`, {
              headers: { authorization: `Bearer ${peer.ownerToken}` },
            })
            const catalog = await catalogRes.json()
            const landed = (catalog.data || []).some(
              (row) => row.package_key === packageKey,
            )
            if (!landed) {
              throw new Error(
                `peer catalog missing ${packageKey}: ${JSON.stringify((catalog.data || []).slice(0, 8))}`,
              )
            }
            // Product still: reopen share picker — after allowed sync, scope is 全部 again.
            const prefer = String(packageKey || PERF_APP_ID).trim()
            const opened = await openHomeAppSheet(page, prefer)
            await clickShareMineItem(page, opened.sheet, shareMenu)
            const picker = page.getByTestId('mine-share-scope')
            await picker.waitFor({ state: 'visible', timeout: 10_000 })
            const allSelected = picker
              .locator('.mine-share-scope-option.is-on')
              .filter({ hasText: allNodes })
            if (!(await allSelected.isVisible().catch(() => false))) {
              await page
                .getByRole('button', { name: allNodes, exact: true })
                .click()
              await allSelected.waitFor({ state: 'visible', timeout: 5_000 })
            }
            return session.docClick(page, allSelected, {
              click: false,
              label:
                locale === 'en'
                  ? 'All mine after sync'
                  : '同步后仍全部我的随造',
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

module.exports = { mineShareScopeFlow }
