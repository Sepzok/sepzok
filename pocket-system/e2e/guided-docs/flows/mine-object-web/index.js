// @ts-check
/**
 * Stage 2: logged-in DSH mine admin creates a Sepzok object, shows sepzok-device
 * QR/string; paste on device-connections confirms into mine (stage 1 path).
 * Rail must not offer paste “join another”.
 */
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { openMineCircle } = require('../../settingsDevices.js')
const { defineActions } = require('../_util.js')
const { gotoHost, tab, waitDock } = require('../host.js')

const FLOW_KEYS = [
  'settings.mineObjects.title',
  'settings.mineObjects.create',
  'settings.mineObjects.pairTitle',
  'settings.mineDevices.pairPasteApply',
  'settings.mineDevices.confirmJoin',
  'settings.hub.deviceConnections',
]
for (const key of FLOW_KEYS) assertKeyInBothLocales(key)

/**
 * @param {import('playwright').Page} page
 */
async function settingsSurface(page) {
  return page.locator('.page.settings-page').filter({ visible: true }).first()
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function openDeviceConnections(page, locale) {
  const hub = hostCopy(locale, 'settings.hub.deviceConnections')
  await tab(page, 'settings').click()
  await settingsSurface(page)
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
function mineObjectWebFlow(locale) {
  const title =
    locale === 'en' ? 'Web Sepzok object pair QR' : '网页随造对象出示配对'
  const createLabel = hostCopy(locale, 'settings.mineObjects.create')
  const confirmLabel = hostCopy(locale, 'settings.mineDevices.confirmJoin')
  const objectName = locale === 'en' ? 'Study server' : '书房服务器'
  const deskName = locale === 'en' ? 'Study computer' : '书房的电脑'

  return {
    id: `mine-object-web-${locale}`,
    flowId: 'mine-object-web',
    title,
    locale,
    auth: 'session',
    chapterTitles: {
      object: locale === 'en' ? 'Object' : '对象',
      join: locale === 'en' ? 'Join' : '加入',
    },
    stepMeta: [
      {
        stepId: 'create-show',
        title: createLabel,
        chapterId: 'object',
      },
      {
        stepId: 'paste-confirm',
        title: confirmLabel,
        chapterId: 'join',
      },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, {
        locale,
        auth: 'session',
        extra: { 'pocket-dsh-mine-admin': '1' },
      })
      await page
        .getByTestId('dsh-mine-admin-root')
        .waitFor({ state: 'visible', timeout: 20_000 })
      // Mine-admin boot is a slim surface (no hostProbe). Local device row
      // is ensured when device-connections loads in the next step.
      return { objectName, deskName, origin: ctx.origin }
    },
    steps: {
      'create-show': defineActions([
        {
          actionId: 'create-object-qr',
          type: 'custom',
          title: createLabel,
          captureStill: true,
          run: async (page, session, state) => {
            await page
              .getByTestId('mine-objects-panel')
              .waitFor({ state: 'visible', timeout: 10_000 })
            // Rail must not offer “join another” paste.
            if (await page.getByTestId('mine-devices-paste-input').count()) {
              throw new Error(
                'mine-object-web: mine admin must not show paste join',
              )
            }
            await page
              .getByTestId('mine-objects-name-input')
              .fill(state.objectName)
            const createBtn = page.getByTestId('mine-objects-create')
            await createBtn.scrollIntoViewIfNeeded()
            await session.docClick(page, createBtn)
            await page
              .getByTestId('mine-objects-pair-qr')
              .waitFor({ state: 'visible', timeout: 10_000 })
            const pairString = await page
              .getByTestId('mine-objects-pair-string')
              .inputValue()
            if (!pairString.startsWith('sepzok-device:v1:')) {
              throw new Error(
                `mine-object-web: expected device pair string, got ${pairString.slice(0, 40)}`,
              )
            }
            state.pairString = pairString
          },
        },
      ]),
      'paste-confirm': defineActions([
        {
          actionId: 'confirm-from-object-pair',
          type: 'custom',
          title: confirmLabel,
          captureStill: true,
          run: async (page, session, state) => {
            await gotoHost(page, state.origin, {
              locale,
              auth: 'session',
            })
            await waitDock(page, locale)
            await page.waitForFunction(
              () => typeof window.__sepzokHostProbe?.mineDevices === 'function',
              null,
              { timeout: 20_000 },
            )
            const raw = String(state.pairString || '')
            const json = raw.replace(/^sepzok-device:v1:/, '')
            const payload = JSON.parse(json)
            await page.evaluate((p) => {
              window.__sepzokHostProbe.mineDevices('propose', {
                deviceId: p.deviceId,
                suggestedName: p.name || p.suggestedName || '设备',
                origin: p.origin,
                anonymousId: p.anonymousId,
              })
            }, payload)
            await openDeviceConnections(page, locale)
            const continueId = `mine-join-continue-${payload.deviceId}`
            await page
              .getByTestId(continueId)
              .waitFor({ state: 'visible', timeout: 10_000 })
            await session.docClick(page, page.getByTestId(continueId))
            await page
              .getByTestId('mine-join-confirm-modal')
              .waitFor({ state: 'visible', timeout: 10_000 })
            const modal = page
              .locator('.modal')
              .filter({ has: page.getByTestId('mine-join-confirm-modal') })
            await page.getByTestId('mine-join-confirm-name').fill(state.deskName)
            const confirmBtn = modal
              .locator('.modal-actions-end button')
              .filter({ hasText: confirmLabel })
            await session.docClick(page, confirmBtn)
            await page
              .getByTestId('mine-devices-list')
              .waitFor({ state: 'visible', timeout: 10_000 })
            const names = await page
              .locator('[data-testid^="mine-device-name-"]')
              .allInnerTexts()
            if (!names.some((n) => n.trim() === state.deskName)) {
              throw new Error(
                `mine-object-web: expected joined name ${state.deskName} in ${JSON.stringify(names)}`,
              )
            }
          },
        },
      ]),
    },
  }
}

module.exports = { mineObjectWebFlow }
