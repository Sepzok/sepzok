// @ts-check
/**
 * Install-base alignment: DSH desktop query + shared StoreCore owner identity
 * stays stable across reload; SepzokMac is not required on this path.
 */
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { clickBracket, defineActions } = require('../_util.js')
const { gotoHost, waitDock } = require('../host.js')

assertKeyInBothLocales('chrome.home.scopeLinked')

/**
 * @param {import('playwright').Page} page
 * @param {string} origin
 */
async function readOwnerShortCode(page, origin) {
  const okRes = await page.request.get(new URL('/__sepzok_replica/ok', origin).href)
  if (!okRes.ok()) {
    throw new Error(`install-base-replica: /ok HTTP ${okRes.status()}`)
  }
  const okBody = await okRes.json()
  if (okBody?.available !== true) {
    throw new Error(
      `install-base-replica: owner unavailable ${JSON.stringify(okBody)}`,
    )
  }
  const rpcRes = await page.request.post(new URL('/__sepzok_replica/rpc', origin).href, {
    data: { method: 'status', body: null },
  })
  const rpc = await rpcRes.json()
  const code = String(rpc?.body?.short_code || '').trim()
  if (!/^[A-Z0-9]{4}$/.test(code)) {
    throw new Error(
      `install-base-replica: bad short_code ${JSON.stringify(rpc)}`,
    )
  }
  return code
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function installBaseReplicaFlow(locale) {
  const scopeLinked = hostCopy(locale, 'chrome.home.scopeLinked')
  return {
    id: `install-base-replica-${locale}`,
    flowId: 'install-base-replica',
    title:
      locale === 'en'
        ? 'Install-base Linked identity'
        : '安装底座互联身份',
    articleId: 'install-base-replica',
    locale,
    auth: 'session',
    viewport: Object.freeze({ width: 1440, height: 900 }),
    chapterTitles: {
      install: locale === 'en' ? 'Install base' : '安装底座',
    },
    stepMeta: [
      {
        stepId: 'dsh-desktop-linked',
        title:
          locale === 'en'
            ? 'DSH desktop Linked + stable code'
            : 'DSH 桌面互联 · 稳定本机码',
        chapterId: 'install',
      },
      {
        stepId: 'identity-reload',
        title:
          locale === 'en'
            ? 'Same code after reload'
            : '刷新后本机码不变',
        chapterId: 'install',
      },
    ],
    async prepareState(page, _session, ctx) {
      const code = await readOwnerShortCode(page, ctx.origin)
      await page.setViewportSize({ width: 1440, height: 900 })
      await gotoHost(page, ctx.origin, {
        locale,
        auth: 'session',
        extra: {
          'pocket-desktop-grid': '1',
          'pocket-dsh-desktop': '1',
        },
      })
      await page.locator('[data-testid="mac-desktop"]').waitFor({
        state: 'visible',
        timeout: 30_000,
      })
      return { origin: ctx.origin, shortCode: code }
    },
    steps: {
      'dsh-desktop-linked': clickBracket({
        beforeTitle: scopeLinked,
        clickTitle: scopeLinked,
        afterTitle: scopeLinked,
        label: scopeLinked,
        getTarget: (page) => page.getByTestId('home-device-menu-trigger'),
        afterWait: async (page, _session, state) => {
          const panel = page.getByTestId('home-device-menu-panel')
          if (!(await panel.isVisible().catch(() => false))) {
            await page.getByTestId('home-device-menu-trigger').click()
            await panel.waitFor({ state: 'visible', timeout: 8_000 })
          }
          await page.getByTestId('home-device-connect-other').click()
          await page
            .getByTestId('linked-home-probing')
            .waitFor({ state: 'hidden', timeout: 60_000 })
            .catch(() => {})
          if (
            await page
              .getByTestId('dsh-linked-need-desktop')
              .isVisible()
              .catch(() => false)
          ) {
            throw new Error(
              'install-base-replica: need-desktop must not show when install-base owner is up',
            )
          }
          await page.getByTestId('linked-device-sheet').waitFor({
            state: 'visible',
            timeout: 30_000,
          })
          const hasMac = await page.evaluate(
            () => typeof window.SepzokMac?.openAppReplicaRpcStart === 'function',
          )
          if (hasMac) {
            throw new Error(
              'install-base-replica: DSH desktop path must not rely on SepzokMac',
            )
          }
          await page.getByTestId('home-device-menu-trigger').click()
          await page.getByTestId('home-device-connect-other').click()
          const codeEl = page.getByTestId('linked-local-code')
          await codeEl.waitFor({ state: 'visible' })
          const text = ((await codeEl.textContent()) || '').trim()
          if (text !== state.shortCode) {
            throw new Error(
              `install-base-replica: UI code ${text} ≠ owner ${state.shortCode}`,
            )
          }
        },
        getAfterTarget: (page) => page.getByTestId('linked-local-code'),
      }),
      'identity-reload': defineActions([
        {
          actionId: 'reload-before',
          title:
            locale === 'en' ? 'Before reload' : '刷新前',
          captureStill: true,
          run: async (page, _session, state) => {
            await page.getByTestId('linked-local-code').waitFor({
              state: 'visible',
            })
            return state
          },
        },
        {
          actionId: 'reload-after',
          title:
            locale === 'en' ? 'Same identity' : '身份仍在',
          captureStill: true,
          run: async (page, _session, state) => {
            const origin = state?.origin
            const expected = state?.shortCode
            if (!origin || !expected) {
              throw new Error('install-base-replica: missing state')
            }
            await gotoHost(page, origin, {
              locale,
              auth: 'session',
              extra: {
                'pocket-desktop-grid': '1',
                'pocket-dsh-desktop': '1',
              },
            })
            await page.locator('[data-testid="mac-desktop"]').waitFor({
              state: 'visible',
              timeout: 30_000,
            })
            await page.getByTestId('home-device-menu-trigger').click()
            await page.getByTestId('home-device-connect-other').click()
            await page
              .locator(
                '[data-testid="linked-home-panel"], [data-testid="linked-device-sheet"], [data-testid="linked-home-chrome-host"]',
              )
              .filter({ visible: true })
              .first()
              .waitFor({
                state: 'visible',
                timeout: 30_000,
              })
            await page.getByTestId('home-device-menu-trigger').click()
            await page.getByTestId('home-device-connect-other').click()
            const text = (
              (await page.getByTestId('linked-local-code').textContent()) || ''
            ).trim()
            if (text !== expected) {
              throw new Error(
                `install-base-replica: identity drifted ${text} ≠ ${expected}`,
              )
            }
            const again = await readOwnerShortCode(page, origin)
            if (again !== expected) {
              throw new Error(
                `install-base-replica: RPC identity drifted ${again} ≠ ${expected}`,
              )
            }
            return state
          },
        },
      ]),
    },
  }
}

module.exports = { installBaseReplicaFlow }
