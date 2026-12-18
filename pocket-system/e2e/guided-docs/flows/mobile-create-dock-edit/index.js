// @ts-check
/**
 * Mobile (iOS-aligned) real path with create replay:
 * invite redeem (register+login fixture) → dock Options → Create app →
 * full expense create → leave home → long-press app → Studio edit.
 *
 * 「注册+登录」= invite gate phone / SMS / invite redeem（与 account-login 同夹具）。
 * 创建入口 = home-chat-dock-menu「创建应用」（新增动作），不是 openCreateCatalog probe。
 * 修改 = 长按宫格进入管理并打开该图标菜单，再点「修改」进入 Studio。
 */
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const {
  E2E_AUTH_INVITE,
  E2E_AUTH_PHONE,
  E2E_AUTH_SMS,
} = require('../../authFixture.js')
const { defineActions } = require('../_util.js')
const {
  byName,
  foregroundStudio,
  gotoHost,
  waitDock,
} = require('../host.js')
const {
  BRIEF_PROMPT,
  assertNoEmptyAppWriteGate,
  clickSendUntilStartMaking,
  confirmCreatePlanStart,
  dismissCompanionPageModal,
  leaveToHomeDock,
  typeCreateComposer,
  waitUsableExpensePreview,
} = require('../create-expense/index.js')
const { openMakeStep } = require('../createTabs.js')

const APP_NAME = '记花销'
const FLOW_KEYS = [
  'library.toolbar.createApp',
  'chrome.home.chatOptions',
  'chrome.inviteGate.sendSms',
  'chrome.inviteGate.redeem',
  'chrome.inviteGate.phonePlaceholder',
  'chrome.inviteGate.smsPlaceholder',
  'chrome.inviteGate.codePlaceholder',
  'chrome.createGuide.brief.start',
  'studio.createIm.execute',
  'studio.createPlan.start',
  'studio.createIm.preview',
  'studio.nav.back',
]

for (const key of FLOW_KEYS) assertKeyInBothLocales(key)

/**
 * @param {'zh-CN' | 'en'} locale
 */
function tFor(locale) {
  return (key) => hostCopy(locale, key)
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 * @param {{ origin: string }} ctx
 */
async function gotoLoginWithReplay(page, locale, ctx) {
  await gotoHost(page, ctx.origin, {
    locale,
    auth: 'login',
    extra: { 'pocket-create-replay': 'expense-v1' },
  })
  await page
    .getByRole('heading', {
      name: hostCopy(locale, 'chrome.inviteGate.title'),
      exact: true,
    })
    .waitFor({ state: 'visible', timeout: 20_000 })
  // Collapsed chooser (先体验 / 登录线上服务) — form opens in redeemInviteLogin.
  await page
    .locator('.invite-gate-secondary')
    .filter({ hasText: hostCopy(locale, 'chrome.inviteGate.redeem') })
    .waitFor({ state: 'visible', timeout: 10_000 })
}

/**
 * Invite gate starts collapsed: 「登录线上服务」reveals the phone form.
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function openInviteLoginForm(page, locale) {
  const phonePh = hostCopy(locale, 'chrome.inviteGate.phonePlaceholder')
  const redeem = hostCopy(locale, 'chrome.inviteGate.redeem')
  const phone = page.getByPlaceholder(phonePh)
  if (await phone.isVisible().catch(() => false)) return
  await page.locator('.invite-gate-secondary').filter({ hasText: redeem }).click()
  await phone.waitFor({ state: 'visible', timeout: 15_000 })
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function redeemInviteLogin(page, locale) {
  const phonePh = hostCopy(locale, 'chrome.inviteGate.phonePlaceholder')
  const smsPh = hostCopy(locale, 'chrome.inviteGate.smsPlaceholder')
  const invitePh = hostCopy(locale, 'chrome.inviteGate.codePlaceholder')
  const sendSms = hostCopy(locale, 'chrome.inviteGate.sendSms')
  const redeem = hostCopy(locale, 'chrome.inviteGate.redeem')
  await openInviteLoginForm(page, locale)
  const legal = page.getByTestId('legal-consent-checkbox')
  if (await legal.count()) {
    const checked = await legal.isChecked().catch(() => false)
    if (!checked) await legal.check()
  }
  await page.getByPlaceholder(phonePh).fill(E2E_AUTH_PHONE)
  const invite = page.getByPlaceholder(invitePh)
  if (await invite.count()) await invite.fill(E2E_AUTH_INVITE)
  const sendBtn = page.getByRole('button', { name: sendSms })
  if (await sendBtn.isVisible().catch(() => false)) {
    await sendBtn.click()
  }
  await page.getByPlaceholder(smsPh).fill(E2E_AUTH_SMS)
  await page
    .locator('.invite-gate-secondary')
    .filter({ hasText: redeem })
    .click()
  await waitDock(page, locale)
  await page.waitForFunction(
    () => window.__sepzokHostProbe?.createReplayActive?.() === true,
    null,
    { timeout: 20_000 },
  )
}

/**
 * @param {import('playwright').Page} page
 */
async function openCreateFromDockOptions(page) {
  const sheet = page.locator('.studio-create-sheet').filter({ visible: true })
  if (await sheet.count()) {
    throw new Error(
      'mobile-create-dock-edit: replay must not open Studio before dock create',
    )
  }
  await page.getByTestId('home-chat-dock-options').click()
  const create = page.getByTestId('home-chat-dock-create')
  await create.waitFor({ state: 'visible', timeout: 8_000 })
  await create.click()
  await foregroundStudio(page)
    .locator('[data-testid="create-idea-brief"]')
    .waitFor({ state: 'visible', timeout: 20_000 })
}

/**
 * Home pager keeps off-screen icon hits in the DOM (negative x). Mouse
 * coords on those miss the button; prefer an in-viewport cell.
 * When `appId` is set, only that launcher cell counts (same-name clutter).
 * @param {import('playwright').Page} page
 * @param {string} appName
 * @param {string} [appId]
 */
async function homeAppIconInViewport(page, appName, appId) {
  const hits = appId
    ? page.locator(
        `.in-use-home .apps-icon-cell[data-app-id="${appId}"] .apps-icon-hit`,
      )
    : page
        .locator('.in-use-home .apps-icon-hit, .in-use-home button.apps-icon-hit')
        .filter({ hasText: appName })
  await hits.first().waitFor({ state: 'attached', timeout: 20_000 })
  const viewport = page.viewportSize() || { width: 390, height: 844 }
  const n = await hits.count()
  for (let i = 0; i < n; i += 1) {
    const el = hits.nth(i)
    const box = await el.boundingBox()
    if (!box || box.width < 2 || box.height < 2) continue
    if (box.x + box.width < 8 || box.x > viewport.width - 8) continue
    if (box.y + box.height < 8 || box.y > viewport.height - 8) continue
    return el
  }
  // Fall back: scroll the first match into view (may still be off a page).
  const first = hits.first()
  await first.evaluate((node) => {
    if (node instanceof HTMLElement) {
      node.scrollIntoView({ block: 'center', inline: 'nearest' })
    }
  })
  return first
}

/**
 * Hold a home app icon until manage mode opens that icon's menu, then tap Edit.
 * Uses PointerEvent dispatch — Playwright mouse.down on pager-off cells
 * hits documentElement (see box.x < 0), so hold never starts.
 * @param {import('playwright').Page} page
 * @param {string} appName
 * @param {string} [appId]
 */
async function dispatchIconPointer(hit, type) {
  await hit.evaluate((el, eventType) => {
    const r = el.getBoundingClientRect()
    const x = r.left + r.width / 2
    const y = r.top + r.height / 2
    el.dispatchEvent(
      new PointerEvent(eventType, {
        bubbles: true,
        cancelable: true,
        composed: true,
        pointerId: 1,
        pointerType: 'touch',
        isPrimary: true,
        clientX: x,
        clientY: y,
        button: 0,
        buttons: eventType === 'pointerdown' ? 1 : 0,
      }),
    )
  }, type)
}

async function longPressHomeAppToEdit(page, appName, appId) {
  const hit = await homeAppIconInViewport(page, appName, appId)
  const box = await hit.boundingBox()
  if (!box || box.x + box.width < 0 || box.x > (page.viewportSize()?.width || 390)) {
    throw new Error(
      `mobile-create-dock-edit: no in-viewport icon for ${appName}${appId ? ` id=${appId}` : ''} box=${JSON.stringify(box)}`,
    )
  }
  await dispatchIconPointer(hit, 'pointerdown')
  try {
    await page.waitForFunction(
      () => {
        const item = document.querySelector(
          '[data-testid="action-sheet-item-edit"]',
        )
        const home = document.querySelector('.in-use-home.is-home-manage')
        return Boolean(
          home && item && item.getClientRects().length > 0,
        )
      },
      null,
      { timeout: 15_000 },
    )
  } catch (err) {
    await dispatchIconPointer(hit, 'pointerup').catch(() => {})
    const dump = await page.evaluate((want) => {
      const icons = [
        ...document.querySelectorAll(
          '.in-use-home .apps-icon-hit, .in-use-home button.apps-icon-hit',
        ),
      ]
        .filter((el) => (el.textContent || '').includes(want))
        .slice(0, 6)
        .map((el) => {
          const r = el.getBoundingClientRect()
          return { x: r.x, y: r.y, w: r.width, h: r.height }
        })
      return {
        icons,
        manage: Boolean(document.querySelector('.in-use-home.is-home-manage')),
        edit: Boolean(
          document.querySelector('[data-testid="action-sheet-item-edit"]'),
        ),
        done: Boolean(document.querySelector('[data-testid="home-manage-done"]')),
        liveLimit: [
          ...document.querySelectorAll('.modal-backdrop, [role="dialog"]'),
        ]
          .filter((el) => el.getClientRects().length > 0)
          .map((el) => (el.textContent || '').slice(0, 80)),
        studio: Boolean(
          document.querySelector(
            '.studio-session-host[data-park-mode="foreground"] .studio-create-sheet',
          ),
        ),
        handoff: Boolean(document.querySelector('.apps-icon-cell.is-handoff')),
      }
    }, appName)
    throw new Error(
      `mobile-create-dock-edit: long-press menu timed out ${JSON.stringify(dump)} — ${err}`,
    )
  }
  await dispatchIconPointer(hit, 'pointerup').catch(() => {})
  await page.waitForFunction(
    () => {
      const item = document.querySelector('[data-testid="action-sheet-item-edit"]')
      const locked = document.querySelector(
        '.action-sheet-backdrop.is-pointer-locked',
      )
      return Boolean(item && item.getClientRects().length > 0 && !locked)
    },
    null,
    { timeout: 5_000 },
  )
  await page.locator('[data-testid="action-sheet-item-edit"]').click()
  await foregroundStudio(page)
    .locator('.studio-create-sheet')
    .filter({ visible: true })
    .first()
    .waitFor({ state: 'visible', timeout: 15_000 })
  const meta = await page.evaluate((wantName) => {
    const a = window.__sepzokHostProbe
    const b = window.__zaogetHostProbe
    const probe = a || b
    const m = probe?.studioAppMeta?.() || null
    const fg = document.querySelector(
      '.studio-session-host[data-park-mode="foreground"]',
    )
    const title =
      fg
        ?.querySelector('.studio-create-sheet')
        ?.getAttribute('data-app-name') ||
      fg?.getAttribute('data-app-name') ||
      ''
    const sheetText = (
      fg?.querySelector('.studio-create-sheet')?.textContent || ''
    ).slice(0, 400)
    return {
      id: m?.id || '',
      title,
      sheetHasName: sheetText.includes(wantName),
      fgAppId: fg?.getAttribute('data-app-id') || '',
    }
  }, appName)
  if (!meta.id && !meta.fgAppId) {
    throw new Error(
      `mobile-create-dock-edit: edit open mismatch ${JSON.stringify(meta)}`,
    )
  }
  if (!meta.sheetHasName && meta.title && !String(meta.title).includes(appName)) {
    throw new Error(
      `mobile-create-dock-edit: edit sheet not for ${appName}: ${JSON.stringify(meta)}`,
    )
  }
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function mobileCreateDockEditFlow(locale) {
  const t = tFor(locale)
  const createLabel = t('library.toolbar.createApp')
  const redeem = t('chrome.inviteGate.redeem')
  const preview = t('studio.createIm.preview')

  return {
    id: `mobile-create-dock-edit-${locale}`,
    flowId: 'mobile-create-dock-edit',
    title:
      locale === 'en'
        ? 'Mobile: login → dock create → edit'
        : '移动端：登录 → 底栏创建 → 修改',
    locale,
    auth: 'login',
    needs: 'commercial',
    extraQuery: { 'pocket-create-replay': 'expense-v1' },
    chapterTitles: {
      login: locale === 'en' ? 'Sign in' : '登录',
      create: locale === 'en' ? 'Create' : '创建',
      edit: locale === 'en' ? 'Edit' : '修改',
    },
    stepMeta: [
      { stepId: 'login', title: redeem, chapterId: 'login' },
      { stepId: 'dock-create', title: createLabel, chapterId: 'create' },
      { stepId: 'make', title: preview, chapterId: 'create' },
      {
        stepId: 'edit',
        title: locale === 'en' ? 'Long-press, then edit' : '长按后修改',
        chapterId: 'edit',
      },
    ],
    async prepareState(page, _session, ctx) {
      const cloudHits = []
      page.on('request', (req) => {
        const url = req.url()
        if (
          /\/v1\/auth\//.test(url) ||
          /\/phone\/(login|send-code)/.test(url)
        ) {
          cloudHits.push(url)
        }
      })
      await gotoLoginWithReplay(page, locale, ctx)
      return { cloudHits, locale }
    },
    steps: {
      login: defineActions([
        {
          actionId: 'redeem',
          type: 'custom',
          title: redeem,
          run: async (page) => {
            await redeemInviteLogin(page, locale)
          },
        },
      ]),
      'dock-create': defineActions([
        {
          actionId: 'open-create',
          type: 'move',
          title: createLabel,
          captureStill: true,
          run: async (page, session) => {
            await page.getByTestId('home-chat-dock-options').click()
            const create = page.getByTestId('home-chat-dock-create')
            await create.waitFor({ state: 'visible', timeout: 8_000 })
            return session.docClick(page, create, {
              click: false,
              label: createLabel,
            })
          },
        },
        {
          actionId: 'click-create',
          type: 'custom',
          title: createLabel,
          run: async (page) => {
            const create = page.getByTestId('home-chat-dock-create')
            if (await create.isVisible().catch(() => false)) {
              await create.click()
            } else {
              await openCreateFromDockOptions(page)
              return
            }
            await foregroundStudio(page)
              .locator('[data-testid="create-idea-brief"]')
              .waitFor({ state: 'visible', timeout: 20_000 })
          },
        },
      ]),
      make: defineActions([
        {
          actionId: 'brief-and-start',
          type: 'custom',
          title: t('chrome.createGuide.brief.start'),
          run: async (page) => {
            const replay = await page.evaluate(() => {
              const probe = window.__sepzokHostProbe || window.__zaogetHostProbe
              if (probe?.createReplayActive?.() === true) {
                return { ok: true, already: true }
              }
              return probe?.installCreateReplay?.('expense-v1') || {
                ok: false,
                error: 'no installCreateReplay',
              }
            })
            if (!replay || replay.ok !== true) {
              throw new Error(
                `mobile-create-dock-edit: create replay not active ${JSON.stringify(replay)}`,
              )
            }
            await page.waitForFunction(
              () => window.__sepzokHostProbe?.createReplayActive?.() === true,
              null,
              { timeout: 20_000 },
            )
            // Same order as create-expense: brief →「开始制作」→ plan confirm → preview.
            await typeCreateComposer(page, BRIEF_PROMPT, locale)
            const startCta = await clickSendUntilStartMaking(page, locale)
            const execute = t('studio.createIm.execute')
            const spot = foregroundStudio(page)
              .locator('[data-testid="create-idea-spot"]')
              .getByRole('button', { name: execute, exact: true })
            if (await spot.isVisible().catch(() => false)) {
              await spot.click()
            } else if (await startCta.isVisible().catch(() => false)) {
              await startCta.click()
            } else {
              await dismissCompanionPageModal(page)
              await openMakeStep(foregroundStudio(page), 'plan')
            }
            await page
              .locator(
                '[data-testid="sepzok-companion-page-modal"][data-page-id="light-app-plan"], [data-testid="create-foot-confirm-open"], [data-testid="create-plan-confirm"], [data-testid="create-plan-auto-make-accept"]',
              )
              .filter({ visible: true })
              .first()
              .waitFor({ state: 'visible', timeout: 60_000 })
              .catch(() => {})
            await confirmCreatePlanStart(page, t)
            await assertNoEmptyAppWriteGate(page)
            await dismissCompanionPageModal(page)
            const stop = t('studio.menu.stop')
            await page.waitForFunction(
              (stopLabel) => {
                const files = window.__sepzokHostProbe?.studioPlanFiles?.() || {}
                const joined = Object.values(files).join('\n')
                if (
                  !joined.includes('pocket.expense.v1') ||
                  String(files['index.html'] || '').includes(
                    'data-pocket-empty-starter',
                  )
                ) {
                  return false
                }
                const sending = [
                  ...document.querySelectorAll('.studio-composer-send'),
                ].some((el) => (el.textContent || '').trim() === stopLabel)
                return !sending
              },
              stop,
              { timeout: 120_000 },
            )
            await waitUsableExpensePreview(page, t, { skipIterateExercise: true })
          },
        },
        {
          actionId: 'remember-app-id',
          type: 'custom',
          title: locale === 'en' ? 'Remember app id' : '记下应用',
          run: async (page, _session, state) => {
            const id = await page.evaluate(() => {
              const probe =
                window.__sepzokHostProbe || window.__zaogetHostProbe
              const meta = probe?.studioAppMeta?.() || null
              const fg = document.querySelector(
                '.studio-session-host[data-park-mode="foreground"]',
              )
              return (
                meta?.id ||
                fg?.getAttribute('data-app-id') ||
                ''
              )
            })
            if (!id) {
              throw new Error(
                'mobile-create-dock-edit: missing created app id after make',
              )
            }
            state.createdAppId = id
          },
        },
      ]),
      edit: defineActions([
        {
          actionId: 'home-and-hold',
          type: 'custom',
          title: locale === 'en' ? 'Long-press, then edit' : '长按后修改',
          run: async (page, _session, state) => {
            await leaveToHomeDock(page, locale, t)
            const appId = state.createdAppId || ''
            await homeAppIconInViewport(page, APP_NAME, appId || undefined)
            await longPressHomeAppToEdit(page, APP_NAME, appId || undefined)
          },
        },
      ]),
    },
    async assert(page, _ctx, state) {
      await foregroundStudio(page)
        .locator('.studio-create-sheet')
        .filter({ visible: true })
        .first()
        .waitFor({ state: 'visible', timeout: 10_000 })
      if (state.cloudHits?.length) {
        throw new Error(
          `mobile-create-dock-edit: expected 0 real login requests, got ${state.cloudHits.join(', ')}`,
        )
      }
      if (state.createdAppId) {
        const openedId = await page.evaluate(() => {
          const probe =
            window.__sepzokHostProbe || window.__zaogetHostProbe
          const meta = probe?.studioAppMeta?.() || null
          const fg = document.querySelector(
            '.studio-session-host[data-park-mode="foreground"]',
          )
          return meta?.id || fg?.getAttribute('data-app-id') || ''
        })
        if (openedId && openedId !== state.createdAppId) {
          throw new Error(
            `mobile-create-dock-edit: edited ${openedId} != created ${state.createdAppId}`,
          )
        }
      }
      const sum = await page
        .evaluate(async () => {
          const frame = document.querySelector(
            '.studio-session-host[data-park-mode="foreground"] iframe',
          )
          if (!(frame instanceof HTMLIFrameElement)) return ''
          try {
            return (
              frame.contentDocument?.getElementById('sum')?.textContent || ''
            )
          } catch {
            return ''
          }
        })
        .catch(() => '')
      void sum
    },
  }
}

module.exports = { mobileCreateDockEditFlow }
