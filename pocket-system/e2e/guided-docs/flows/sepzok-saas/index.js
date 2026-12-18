// @ts-check
/**
 * Host path: 我的 → space_menu_home peer → MinePeerMenuGrid (grid + list).
 * Fixture HTTP peer only feeds /v1 + /v1/space-menus; acceptance is the real home surface.
 * Do not mount the DEV SaaS trial page (see e2e-real-product-surface).
 */
const http = require('node:http')
const { defineActions } = require('../_util.js')
const { gotoHost, waitDock } = require('../host.js')

const PEER_ID = 'e2e_space_menu_peer'

/**
 * @param {'zh-CN' | 'en'} locale
 */
function fixtureMenus(locale) {
  const en = locale === 'en'
  const spaceId = 'e2e-space-menu'
  return [
    {
      id: 'sv.menu_temp_sessions',
      title: en ? 'Temporary sessions' : '临时会话',
      parent: null,
      actionId: null,
      sequence: 5,
    },
    {
      id: `sv.views:space:${spaceId}`,
      title: en ? 'Views' : '视图',
      parent: null,
      actionId: null,
      sequence: 8,
    },
    {
      id: `sv.view:space:${spaceId}:kanban`,
      title: en ? 'Kanban' : '看板',
      parent: `sv.views:space:${spaceId}`,
      actionId: 'sv.open_view:kanban',
      sequence: 10,
    },
    {
      id: 'peer-home',
      title: en ? 'Home' : '首页',
      parent: null,
      actionId: 'peer.home',
      sequence: 20,
    },
    {
      id: 'peer-apps',
      title: en ? 'Apps' : '应用',
      parent: null,
      actionId: 'peer.apps',
      sequence: 21,
    },
    {
      id: 'peer-tools',
      title: en ? 'Tools' : '工具',
      parent: null,
      actionId: null,
      sequence: 22,
    },
  ]
}

/**
 * @param {'zh-CN' | 'en'} locale
 * @returns {Promise<{ origin: string, dispose: () => void }>}
 */
function startSpaceMenuPeer(locale) {
  const menus = fixtureMenus(locale)
  const server = http.createServer((req, res) => {
    const url = String(req.url || '').split('?')[0]
    res.setHeader('access-control-allow-origin', '*')
    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      res.end()
      return
    }
    if (req.method === 'GET' && (url === '/v1' || url === '/v1/')) {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ capabilities: { space_menu_home: true } }))
      return
    }
    if (req.method === 'GET' && url === '/v1/space-menus') {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(
        JSON.stringify({
          ok: true,
          spaceId: 'e2e-space-menu',
          spacePath: '/tmp/e2e-space-menu',
          menus,
        }),
      )
      return
    }
    res.writeHead(404, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ error: 'not_found' }))
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const addr = /** @type {import('node:net').AddressInfo} */ (server.address())
      let closed = false
      resolve({
        origin: `http://127.0.0.1:${addr.port}`,
        dispose: () => {
          if (closed) return
          closed = true
          server.close()
        },
      })
    })
  })
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function dismissLinkedSheets(page, locale) {
  for (const testId of [
    'linked-device-sheet-close',
    'linked-discover-self-close',
  ]) {
    const close = page.getByTestId(testId)
    if (await close.isVisible().catch(() => false)) {
      await close.click({ force: true }).catch(() => undefined)
    }
  }
  const backdrops = page.locator('.linked-home-sheet-backdrop')
  const n = await backdrops.count().catch(() => 0)
  for (let i = 0; i < n; i++) {
    const b = backdrops.nth(i)
    if (await b.isVisible().catch(() => false)) {
      await b.click({ force: true }).catch(() => undefined)
    }
  }
  for (const name of locale === 'en' ? ['Close', 'Cancel'] : ['关闭', '取消']) {
    const btn = page.getByRole('button', { name, exact: true })
    if (await btn.isVisible().catch(() => false)) {
      await btn.click({ force: true }).catch(() => undefined)
    }
  }
  await page
    .locator('.linked-home-sheet-backdrop')
    .first()
    .waitFor({ state: 'hidden', timeout: 5_000 })
    .catch(() => undefined)
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function openHomeDeviceMenu(page, locale) {
  await dismissLinkedSheets(page, locale)
  const panel = page.getByTestId('home-device-menu-panel')
  if (await panel.isVisible().catch(() => false)) return
  await page.getByTestId('home-device-menu-trigger').click({ force: true })
  await panel.waitFor({ state: 'visible', timeout: 10_000 })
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
      `sepzok-saas: seed mine peer failed: ${result?.error || 'unknown'}`,
    )
  }
}

/**
 * @param {import('playwright').Page} page
 */
async function assertHostMineSurface(page) {
  const href = page.url()
  if (/[?&]pocket-saas-[^=]+=/.test(href)) {
    throw new Error(`sepzok-saas: host path must not use SaaS trial query, got ${href}`)
  }
  await page.getByTestId('home-env-volume').waitFor({ state: 'visible', timeout: 10_000 })
}

/**
 * Inner MinePeerMenuGrid (has data-layout); outer wrap reuses the same testid.
 * @param {import('playwright').Page} page
 */
function menuGrid(page) {
  return page.locator('[data-testid="mine-peer-menu-grid"][data-layout]')
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function sepzokSaasFlow(locale) {
  const peerName = locale === 'en' ? 'Menu peer' : '菜单节点'
  const expectHome = locale === 'en' ? 'Home' : '首页'

  return {
    id: `sepzok-saas-${locale}`,
    flowId: 'sepzok-saas',
    title:
      locale === 'en'
        ? 'Mine peer space menu'
        : '我的节点空间菜单',
    articleId: 'sepzok-saas',
    locale,
    auth: 'session',
    chapterTitles: {
      mine: locale === 'en' ? 'Mine' : '我的',
    },
    stepMeta: [
      {
        stepId: 'mine-menu-grid',
        title:
          locale === 'en' ? 'Mine peer menu grid' : '我的节点菜单宫格',
        chapterId: 'mine',
      },
      {
        stepId: 'mine-menu-list',
        title:
          locale === 'en' ? 'Mine peer menu list' : '我的节点菜单列表',
        chapterId: 'mine',
      },
    ],
    async prepareState(page, _session, ctx) {
      const peer = await startSpaceMenuPeer(locale)
      const dispose = () => peer.dispose()
      try {
        await gotoHost(page, ctx.origin, { locale, auth: 'session' })
        await waitDock(page, locale)
        await assertHostMineSurface(page)
        await page.waitForFunction(
          () => typeof window.__sepzokHostProbe?.mineDevices === 'function',
          null,
          { timeout: 20_000 },
        )
        await seedMinePeer(page, PEER_ID, peerName, peer.origin)
        // Remount host so InUseHomeView re-reads minePeers (menu useMemo is
        // gated on that state; join alone does not refresh an already-mounted home).
        await gotoHost(page, ctx.origin, { locale, auth: 'session' })
        await waitDock(page, locale)
        await assertHostMineSurface(page)
        await openHomeDeviceMenu(page, locale)
        const mineRow = page.locator(
          `[data-testid="home-device-row-mine"][data-device-id="mine:${PEER_ID}"]`,
        )
        await mineRow.waitFor({ state: 'visible', timeout: 15_000 })
        await mineRow.click({ force: true })
        await page
          .getByTestId('mine-home-nodes')
          .waitFor({ state: 'visible', timeout: 15_000 })
        const peerNode = page.getByTestId(`mine-home-node-${PEER_ID}`)
        await peerNode.waitFor({ state: 'attached', timeout: 15_000 })
        const envId = await peerNode.getAttribute('data-env-id')
        if (!envId || !envId.startsWith('peer:')) {
          throw new Error(`sepzok-saas: expected peer: env id, got ${envId}`)
        }
        // Menu select already sets minePeerOrigin + scrolls; wait for that peer volume.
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
          { timeout: 20_000 },
        )
        await menuGrid(page).waitFor({ state: 'visible', timeout: 20_000 })
        return {
          origin: ctx.origin,
          peerOrigin: peer.origin,
          dispose,
          peerName,
          envId,
        }
      } catch (err) {
        dispose()
        throw err
      }
    },
    steps: {
      'mine-menu-grid': defineActions([
        {
          actionId: 'show-mine-menu-grid',
          type: 'custom',
          title:
            locale === 'en' ? 'Mine peer menu grid' : '我的节点菜单宫格',
          captureStill: true,
          run: async (page, _session, state) => {
            try {
              await assertHostMineSurface(page)
              const grid = menuGrid(page)
              await grid.waitFor({ state: 'visible', timeout: 15_000 })
              if (
                (await page
                  .locator(
                    '[data-testid="mine-peer-menu-grid"][data-fixture]',
                  )
                  .count()) > 0
              ) {
                throw new Error(
                  'sepzok-saas: mine menu must not use data-fixture',
                )
              }
              await page
                .getByTestId('mine-peer-menu-layout')
                .waitFor({ state: 'visible', timeout: 5_000 })
              await page
                .getByTestId('mine-peer-menu-tiles')
                .waitFor({ state: 'visible', timeout: 10_000 })
              const items = page.getByTestId('mine-peer-menu-item')
              if ((await items.count()) < 2) {
                throw new Error('sepzok-saas: mine menu grid needs ≥2 items')
              }
              await page
                .getByTestId('mine-peer-menu-item')
                .filter({ hasText: expectHome })
                .first()
                .waitFor({ state: 'visible', timeout: 5_000 })
              const layout = await grid.getAttribute('data-layout')
              if (layout !== 'grid') {
                throw new Error(
                  `sepzok-saas: mine menu expected data-layout=grid, got ${layout}`,
                )
              }
            } catch (err) {
              if (typeof state?.dispose === 'function') state.dispose()
              throw err
            }
          },
        },
      ]),
      'mine-menu-list': defineActions([
        {
          actionId: 'show-mine-menu-list',
          type: 'custom',
          title:
            locale === 'en' ? 'Mine peer menu list' : '我的节点菜单列表',
          captureStill: true,
          run: async (page, session, state) => {
            try {
              await assertHostMineSurface(page)
              await session.docClick(
                page,
                page.getByTestId('mine-peer-menu-layout-list'),
              )
              await page
                .getByTestId('mine-peer-menu-list')
                .waitFor({ state: 'visible', timeout: 10_000 })
              const items = page.getByTestId('mine-peer-menu-item')
              if ((await items.count()) < 2) {
                throw new Error('sepzok-saas: mine menu list needs ≥2 items')
              }
              const layout = await menuGrid(page).getAttribute('data-layout')
              if (layout !== 'list') {
                throw new Error(
                  `sepzok-saas: mine menu expected data-layout=list, got ${layout}`,
                )
              }
              const listBtn = page.getByTestId('mine-peer-menu-layout-list')
              await listBtn.waitFor({ state: 'visible', timeout: 5_000 })
              if ((await listBtn.getAttribute('aria-pressed')) !== 'true') {
                throw new Error(
                  'sepzok-saas: mine menu list toggle must be aria-pressed=true',
                )
              }
              if (locale === 'zh-CN') {
                // Icon-only toggle: the accessible name carries the label.
                if ((await listBtn.getAttribute('aria-label')) !== '列表') {
                  throw new Error('sepzok-saas: list toggle aria-label must be 列表')
                }
              }
            } finally {
              if (typeof state?.dispose === 'function') state.dispose()
            }
          },
        },
      ]),
    },
  }
}

module.exports = { sepzokSaasFlow }
