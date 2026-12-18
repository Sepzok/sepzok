// @ts-check
const { hostCopy } = require('../hostCopy.js')
const { hostUrl } = require('../url.js')

const VIEWPORT = Object.freeze({ width: 390, height: 844 })

/**
 * @param {import('playwright').Page} page
 * @param {string} name
 */
function byName(page, name) {
  return page.getByRole('button', { name, exact: true }).filter({ visible: true })
}

/**
 * @param {import('playwright').Page} page
 * @param {string} name
 */
function byNameLoose(page, name) {
  return page.getByRole('button', { name })
}

const MENU_GUIDES = new Set([
  'library-tab',
  'discover-tab',
  'settings-tab',
])

/**
 * Phone home keeps library / discover / settings inside the closed options menu.
 * @param {import('playwright').Page} page
 * @param {string} guide
 */
const MENU_GUIDE_ACTIONS = new Set(['click', 'tap', 'waitFor'])
const MENU_GUIDE_CHAIN = new Set(['filter', 'first', 'last', 'nth', 'or', 'and', 'locator'])

/**
 * @param {import('playwright').Page} page
 * @param {string} guide
 * @param {import('playwright').Locator} loc
 */
function menuGuideLocator(page, guide, loc) {
  return new Proxy(loc, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver)
      if (MENU_GUIDE_ACTIONS.has(prop)) {
        return async (...args) => {
          await revealMenuGuide(page, guide)
          return target[prop](...args)
        }
      }
      if (typeof value === 'function' && MENU_GUIDE_CHAIN.has(prop)) {
        return (...args) =>
          menuGuideLocator(page, guide, value.bind(target)(...args))
      }
      return typeof value === 'function' ? value.bind(target) : value
    },
  })
}

async function revealMenuGuide(page, guide) {
  if (!MENU_GUIDES.has(guide)) return
  const visible = page.locator(`[data-guide-target="${guide}"]`).filter({ visible: true })
  if ((await visible.count()) > 0) return
  const options = page.getByTestId('home-chat-dock-options')
  if (!(await options.isVisible().catch(() => false))) return
  await openHomeChatOptions(page)
}

/**
 * @param {import('playwright').Page} page
 * @param {string} id
 */
function tab(page, id) {
  if (id === 'home') {
    return page.locator('.in-use-home').filter({ visible: true })
  }
  const guide = {
    library: 'library-tab',
    discover: 'discover-tab',
    settings: 'settings-tab',
    dictation: 'dock-dictation',
    project: 'dock-project',
  }[id]
  if (guide) {
    const loc = page.locator(`[data-guide-target="${guide}"]`).filter({ visible: true })
    return menuGuideLocator(page, guide, loc)
  }
  return page.locator(`[data-shell-tab="${id}"]`)
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
/**
 * Mobile dockless home chrome, or desktop launcher dock when present.
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function openHomeChatOptions(page) {
  const menu = page.getByTestId('home-chat-dock-menu')
  if ((await menu.count()) > 0 && (await menu.isVisible().catch(() => false))) {
    return
  }
  await page.getByTestId('home-chat-dock-options').click()
  await menu.waitFor({ state: 'visible', timeout: 10_000 })
}

/**
 * Open the host chats list (probe / 对话页「对话」). Dock has no create slot.
 * @param {import('playwright').Page} page
 */
async function openCreateCatalog(page) {
  await page
    .waitForFunction(
      () =>
        typeof (
          window.__sepzokHostProbe?.openChatsSurface ||
          window.__zaogetHostProbe?.openChatsSurface
        ) === 'function',
      null,
      { timeout: 20_000 },
    )
    .catch(() => {})
  const opened = await page.evaluate(() => {
    const a = window.__sepzokHostProbe
    const b = window.__zaogetHostProbe
    const open = a?.openChatsSurface || b?.openChatsSurface
    if (typeof open !== 'function') return { ok: false, error: 'missing_fn' }
    try {
      return open() || { ok: false, error: 'empty_return' }
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      }
    }
  })
  if (opened && opened.ok) {
    await waitChatsSurface(page)
    return
  }
  // Fallback: open the chats list from home.
  await openHostChats(page)
  const chatsTab = page
    .locator('[data-guide-target="chat-page-chats"]')
    .filter({ visible: true })
  if ((await chatsTab.count()) > 0) {
    await chatsTab.first().click()
    await waitChatsSurface(page)
    return
  }
  throw new Error(
    `openCreateCatalog: openChatsSurface failed ${JSON.stringify(opened)}`,
  )
}

/**
 * Open the host chats list from dockless home (keyboard / hold strip) or probe.
 * @param {import('playwright').Page} page
 */
async function openHostChats(page) {
  const list = page
    .locator('.library-store:not([inert]) [data-guide-target="new-chat"]')
    .filter({ visible: true })
  if ((await list.count()) > 0) return
  const opened = await page.evaluate(() => {
    const a = window.__sepzokHostProbe
    const b = window.__zaogetHostProbe
    const open = a?.openVoiceChat || b?.openVoiceChat
    if (typeof open !== 'function') return false
    const r = open()
    return Boolean(r?.ok !== false)
  })
  if (!opened) {
    const composer = page.getByTestId('root-host-chat-composer')
    if (await composer.isVisible().catch(() => false)) {
      const textarea = composer.locator('textarea').first()
      await textarea.click()
    } else {
      throw new Error('openHostChats: root composer not visible')
    }
  }
  await waitChatsSurface(page)
}

/**
 * Project lives on conversation chrome after dockless home (not the home options menu).
 * Opens the chats list first when `dock-project` is not already on screen.
 * @param {import('playwright').Page} page
 */
async function openProjectFromChat(page) {
  // Capability / speech sheet can cover mobile chat chrome after a send.
  const blocking = page.locator('.modal-backdrop').filter({ visible: true })
  if (await blocking.count()) {
    const close = blocking.locator('button').filter({ hasText: /关闭|Close/i })
    if (await close.count()) await close.first().click()
    else await blocking.first().click({ position: { x: 8, y: 8 } }).catch(() => {})
    await blocking.first().waitFor({ state: 'hidden', timeout: 8_000 }).catch(() => {})
  }
  const projectBtn = page.locator('[data-guide-target="dock-project"]').filter({
    visible: true,
  })
  if ((await projectBtn.count()) > 0) {
    await projectBtn.first().click()
    return
  }
  await openHostChats(page)
  await page
    .locator('[data-guide-target="dock-project"]')
    .filter({ visible: true })
    .first()
    .click()
}

async function waitDock(page, locale) {
  await page.locator('[data-testid="home-info-bar"]').waitFor({
    state: 'visible',
    timeout: 30_000,
  })
  // Mobile home also mounts dock-project for Session Views seats; prefer
  // home-chat-dock so we do not wait for desktop-only library-tab chrome.
  const mobileDock = page.getByTestId('home-chat-dock').filter({ visible: true })
  if ((await mobileDock.count()) === 0) {
    const desktopDock = page
      .locator('[data-guide-target="dock-project"]')
      .filter({ visible: true })
    if ((await desktopDock.count()) > 0) {
      await desktopDock.waitFor({ state: 'visible', timeout: 30_000 })
      await page.locator('[data-guide-target="library-tab"]').waitFor({
        state: 'visible',
      })
      await page.locator('[data-guide-target="discover-tab"]').waitFor({
        state: 'visible',
      })
      await page.locator('[data-guide-target="settings-tab"]').waitFor({
        state: 'visible',
        timeout: 30_000,
      })
      const project = hostCopy(locale, 'chrome.dock.project')
      await page
        .locator('[data-guide-target="dock-project"]')
        .getByText(project, { exact: true })
        .waitFor({ state: 'visible' })
      return
    }
  }
  await page.getByTestId('home-chat-dock').waitFor({
    state: 'visible',
    timeout: 30_000,
  })
  await page.getByTestId('root-host-chat-composer').waitFor({
    state: 'visible',
    timeout: 30_000,
  })
  await page.locator('[data-testid="home-info-devices"]').waitFor({
    state: 'visible',
    timeout: 30_000,
  })
  await openHomeChatOptions(page)
  await page.locator('[data-guide-target="settings-tab"]').waitFor({
    state: 'visible',
    timeout: 10_000,
  })
  // Close menu so later steps start from a clean dock.
  await page.keyboard.press('Escape').catch(() => {})
  await page.getByTestId('home-chat-dock-options').click().catch(() => {})
  await page.getByTestId('home-chat-dock-menu').waitFor({
    state: 'hidden',
    timeout: 5_000,
  }).catch(() => {})
}

/**
 * Visible page chrome (HostSwipe keeps sibling panes in DOM).
 * @param {import('playwright').Page} page
 * @param {string} name
 */
function visibleHeading(page, name) {
  return page.getByRole('heading', { name, exact: true }).first()
}

/**
 * Dock Manage: apps grid with Done. Must not show the chats first row.
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function waitManageSurface(page, locale) {
  const done = hostCopy(locale, 'library.apps.done')
  const doneCtrl = page
    .getByTestId('home-manage-done')
    .or(page.getByTestId('library-apps-done'))
    .filter({ visible: true })
    .first()
  await doneCtrl.waitFor({ state: 'visible', timeout: 20_000 })
  await page.getByRole('button', { name: done, exact: true }).filter({ visible: true }).first().waitFor({
    state: 'visible',
  })
  const plus = hostCopy(locale, 'library.toolbar.new')
  await page.getByLabel(plus, { exact: true }).filter({ visible: true }).waitFor({
    state: 'visible',
  })
  const newChat = page.locator('[data-guide-target="new-chat"]').filter({ visible: true })
  if (await newChat.count()) {
    throw new Error('manage surface must not show new-chat')
  }
}

/**
 * Search toggle / new-chat must sit inside the chats head, not clipped.
 * @param {import('playwright').Page} page
 * @param {string} selector
 * @param {string} label
 */
async function assertChatsHeadControl(page, selector, label) {
  const head = page.locator('.library-store:not([inert]) .host-page-head').first()
  const el = page.locator(selector).first()
  await el.waitFor({ state: 'visible', timeout: 8_000 })
  const headBox = await head.boundingBox()
  const box = await el.boundingBox()
  if (!headBox || !box) {
    throw new Error(`chats ${label} or head has no box`)
  }
  const slop = 1
  const overflowRight = box.x + box.width - (headBox.x + headBox.width)
  const overflowLeft = headBox.x - box.x
  const viewport = page.viewportSize()
  const pastViewport = viewport && box.x + box.width > viewport.width + slop
  if (overflowRight > slop || overflowLeft > slop || pastViewport) {
    throw new Error(
      `chats ${label} outside head: overflowRight=${overflowRight.toFixed(1)} overflowLeft=${overflowLeft.toFixed(1)} pastViewport=${Boolean(pastViewport)} box=${JSON.stringify(box)} head=${JSON.stringify(headBox)}`,
    )
  }
}

/**
 * Search toggle must sit inside the chats head, not clipped past the pane.
 * @param {import('playwright').Page} page
 */
async function assertChatsSearchInHead(page) {
  await assertChatsHeadControl(
    page,
    '.library-store:not([inert]) .host-page-head .library-search-toggle',
    'search',
  )
}

/**
 * New chat compose stays in the chats head, not a list row.
 * @param {import('playwright').Page} page
 */
async function assertChatsComposeInHead(page) {
  const compose = page.locator(
    '.library-store:not([inert]) .host-page-head [data-guide-target="new-chat"]',
  )
  await assertChatsHeadControl(
    page,
    '.library-store:not([inert]) .host-page-head [data-guide-target="new-chat"]',
    'new-chat',
  )
  const label = (await compose.innerText()).replace(/\s+/g, ' ').trim()
  if (!label) {
    throw new Error('new-chat must show a visible label')
  }
  const box = await compose.boundingBox()
  const head = await page
    .locator('.library-store:not([inert]) .host-page-head')
    .first()
    .boundingBox()
  if (box && head && box.width < head.width * 0.7) {
    throw new Error(
      `new-chat must span the head: width=${box.width.toFixed(1)} head=${head.width.toFixed(1)}`,
    )
  }
  const listRow = page.locator('.library-store:not([inert]) .host-row-new-chat')
  if (await listRow.count()) {
    throw new Error('chats list must not show a new-chat row')
  }
}

/**
 * Dock Create: host chat list; new chat is a header compose control.
 * @param {import('playwright').Page} page
 */
async function waitChatsSurface(page) {
  await page
    .locator('.library-store:not([inert]) [data-guide-target="new-chat"]')
    .filter({ visible: true })
    .first()
    .waitFor({ state: 'visible', timeout: 15_000 })
  if (page.__androidSurface) return
  await assertChatsSearchInHead(page)
  await assertChatsComposeInHead(page)
}

/**
 * Boot / mid-run may show the agreement dialog. Clear it via the product
 * 「不同意 / Disagree」control (enters experience mode) so dock / create
 * chrome stay clickable.
 * Do not remove `.modal-backdrop` or force-click through the dialog.
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} [locale]
 * @returns {Promise<boolean>} true when a dialog was dismissed
 */
async function dismissLegalReconsent(page, locale) {
  const lead = page.locator('[data-testid="legal-prompt"]')
  // Boot offer can paint one frame after dock — short wait, then no-op.
  if (!(await lead.first().isVisible().catch(() => false))) {
    try {
      await lead.first().waitFor({ state: 'visible', timeout: 800 })
    } catch {
      return false
    }
  }

  const names = locale
    ? [hostCopy(locale, 'settings.online.legal.launchExperience')]
    : [
        hostCopy('zh-CN', 'settings.online.legal.launchExperience'),
        hostCopy('en', 'settings.online.legal.launchExperience'),
      ]
  for (const later of names) {
    const btn = page
      .getByRole('button', { name: later, exact: true })
      .filter({ visible: true })
    if (!(await btn.count())) continue
    await btn.first().click({ timeout: 8_000 })
    await lead.first().waitFor({ state: 'hidden', timeout: 8_000 })
    await assertNoLegalReconsentBlocking(page)
    return true
  }
  throw new Error(
    'agreement dialog is open but the product Disagree button was missing or click failed; use dismissLegalReconsent / hostCopy(settings.online.legal.launchExperience) — do not remove .modal-backdrop or force-click covered chrome',
  )
}

/**
 * Agree so official LLM is allowed. Clicks the product confirm label.
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} [locale]
 * @returns {Promise<boolean>}
 */
async function acceptLegalReconsent(page, locale) {
  const lead = page.locator('[data-testid="legal-prompt"]')
  if (!(await lead.first().isVisible().catch(() => false))) {
    try {
      await lead.first().waitFor({ state: 'visible', timeout: 800 })
    } catch {
      return false
    }
  }

  const names = locale
    ? [hostCopy(locale, 'settings.online.legal.launchAgree')]
    : [
        hostCopy('zh-CN', 'settings.online.legal.launchAgree'),
        hostCopy('en', 'settings.online.legal.launchAgree'),
      ]
  for (const confirm of names) {
    const btn = page
      .getByRole('button', { name: confirm, exact: true })
      .filter({ visible: true })
    if (!(await btn.count())) continue
    await btn.first().click({ timeout: 8_000 })
    await lead.first().waitFor({ state: 'hidden', timeout: 8_000 })
    await assertNoLegalReconsentBlocking(page)
    return true
  }
  throw new Error(
    'agreement dialog is open but Agree was missing or click failed; use acceptLegalReconsent / hostCopy(settings.online.legal.launchAgree) — do not remove .modal-backdrop',
  )
}

/**
 * Fail loudly if protocol reconsent still covers the host.
 * @param {import('playwright').Page} page
 */
async function assertNoLegalReconsentBlocking(page) {
  const visible = await page
    .locator('[data-testid="legal-prompt"]')
    .filter({ visible: true })
    .count()
  if (visible > 0) {
    throw new Error(
      'legal reconsent still visible after dismiss/accept; chrome is blocked — call dismissLegalReconsent or acceptLegalReconsent via gotoHost, do not strip .modal-backdrop',
    )
  }
}

/**
 * Installed app is already on the host page after emu-cdp ready.
 * Must not wait for Vite mock query params (APK ignores them).
 * @param {import('playwright').Page} page
 * @param {{
 *   locale: 'zh-CN' | 'en',
 *   auth?: 'session' | 'login' | 'guest' | 'live',
 *   extra?: Record<string, string>,
 * }} opts
 */
function studioSheetCovering() {
  return [...document.querySelectorAll('.studio-create-sheet')].some((el) => {
    const st = getComputedStyle(el)
    if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) {
      return false
    }
    const r = el.getBoundingClientRect()
    return r.width > 2 && r.height > 2
  })
}

async function applyCreatePlanAutoMakePref(page, extra) {
  const replay = extra && extra['pocket-create-replay']
  const auto = extra && extra['pocket-create-auto-make']
  /** Explicit ask|auto|manual; replay without query still defaults to manual. */
  let mode = ''
  if (auto === 'auto' || auto === 'ask' || auto === 'manual') {
    mode = auto
  } else if (replay) {
    mode = 'manual'
  }
  if (!mode) return
  await page.evaluate((value) => {
    try {
      localStorage.setItem(
        'sepzok.studio.createPlanAutoMake.v1',
        JSON.stringify({ mode: value }),
      )
      window.dispatchEvent(new Event('pocket-create-plan-auto-make'))
    } catch {
      /* ignore */
    }
  }, mode)
}

async function prepareAndroidHost(page, opts) {
  for (let i = 0; i < 16; i += 1) {
    const covering = await page.evaluate(studioSheetCovering)
    const dock = page
      .locator(
        '[data-testid="home-chat-dock"], [data-guide-target="dock-project"]',
      )
      .filter({ visible: true })
    if (!covering && (await dock.count())) break
    const clickedBack = await page.evaluate(() => {
      const backs = [...document.querySelectorAll('.page-back')]
      const vis = backs.filter((b) => {
        if (!(b instanceof HTMLElement)) return false
        const r = b.getBoundingClientRect()
        const st = getComputedStyle(b)
        return (
          r.width > 20 &&
          r.height > 20 &&
          st.visibility !== 'hidden' &&
          Number(st.opacity) !== 0
        )
      })
      vis.sort(
        (a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width,
      )
      const top = vis[0]
      if (!(top instanceof HTMLElement)) return false
      top.click()
      return true
    })
    if (clickedBack) {
      await page.waitForTimeout(400)
      continue
    }
    await page.evaluate(() => {
      const probe = window.__sepzokHostProbe || window.__zaogetHostProbe
      if (probe && typeof probe.goHome === 'function') probe.goHome()
      else if (typeof window.__sepzokGoHome === 'function') window.__sepzokGoHome()
    })
    await page.waitForTimeout(400)
  }
  await waitDock(page, opts.locale)
  if (opts?.auth === 'live') await acceptLegalReconsent(page, opts.locale)
  else await dismissLegalReconsent(page, opts.locale)
  await assertNoLegalReconsentBlocking(page)
  await page.waitForFunction(
    () => {
      return ![...document.querySelectorAll('.studio-create-sheet')].some((el) => {
        const st = getComputedStyle(el)
        if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) {
          return false
        }
        const r = el.getBoundingClientRect()
        return r.width > 2 && r.height > 2
      })
    },
    null,
    { timeout: 15_000 },
  )
  const replay = opts?.extra && opts.extra['pocket-create-replay']
  await applyCreatePlanAutoMakePref(page, opts?.extra)
  if (!replay) return
  const installed = await page.evaluate(
    (id) => window.__sepzokHostProbe.installCreateReplay(id),
    replay,
  )
  if (!installed || installed.ok !== true || installed.id !== replay) {
    throw new Error(`installCreateReplay failed: ${JSON.stringify(installed)}`)
  }
  const sheetOpen = await page.evaluate(() =>
    [...document.querySelectorAll('.studio-create-sheet')].some((el) => {
      const st = getComputedStyle(el)
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) {
        return false
      }
      const r = el.getBoundingClientRect()
      return r.width > 2 && r.height > 2
    }),
  )
  if (sheetOpen) throw new Error('android e2e: lab must not open Studio')
  await page.waitForFunction(
    () => window.__sepzokHostProbe?.createReplayActive?.() === true,
    null,
    { timeout: 20_000 },
  )
}

async function gotoHost(page, origin, opts) {
  if (page && page.__androidSurface) {
    await prepareAndroidHost(page, opts)
    return
  }
  await page.goto(hostUrl(origin, opts), {
    waitUntil: 'domcontentloaded',
    timeout: 120_000,
  })
  await page.waitForFunction(
    () => document.documentElement.dataset.pocketE2e === '1',
    null,
    { timeout: 60_000 },
  )
  if (opts?.auth === 'live') await acceptLegalReconsent(page, opts.locale)
  else await dismissLegalReconsent(page, opts.locale)
  await assertNoLegalReconsentBlocking(page)
  await applyCreatePlanAutoMakePref(page, opts?.extra)
}

/**
 * DEV e2e hook: open DisplayCastView (library overflow needs a writable app store).
 * @param {import('playwright').Page} page
 */
async function openDisplayCast(page) {
  await page.waitForFunction(
    () => typeof window.__sepzokE2eOpenDisplayCast === 'function',
    null,
    { timeout: 15_000 },
  )
  await page.evaluate(() => {
    window.__sepzokE2eOpenDisplayCast()
  })
}

/**
 * @param {import('playwright').Page} page
 */
async function readViteMode(page) {
  return page.evaluate(() => document.documentElement.dataset.pocketViteMode || '')
}

/**
 * @param {import('playwright').Page} page
 * @param {string} text
 */
function visibleText(page, text) {
  return page.getByText(text, { exact: true }).filter({ visible: true }).first()
}

/**
 * Current Studio session. Parked sessions stay mounted off-screen
 * (`opacity: 0`) and still count as Playwright-visible.
 * @param {import('playwright').Page} page
 */
function foregroundStudio(page) {
  return page.locator('.studio-session-host[data-park-mode="foreground"]')
}

/**
 * Preview iframe in the foreground Studio (create replay / run).
 * @param {import('playwright').Page} page
 */
function previewFrame(page) {
  return foregroundStudio(page).locator('iframe.preview-frame').contentFrame()
}

/**
 * @param {import('playwright').Page} page
 * @param {string} name
 */
function studioByName(page, name) {
  return foregroundStudio(page)
    .getByRole('button', { name, exact: true })
    .filter({ visible: true })
}

/**
 * 使用说明在独立弹层里。点控件必须落在面板上，否则会点到 scrim 后面的设置页。
 * @param {import('playwright').Page} page
 */
function helpPanel(page) {
  return page.locator('.help-docs-panel').filter({ visible: true }).first()
}

/**
 * @param {import('playwright').Page} page
 */
async function waitHelpPanel(page) {
  const panel = helpPanel(page)
  await panel.waitFor({ state: 'visible', timeout: 15_000 })
  return panel
}

/**
 * @param {import('playwright').Page} page
 * @param {string} title
 */
function helpNavRow(page, title) {
  return helpPanel(page)
    .locator('.settings-nav-row')
    .filter({
      has: page.locator('.settings-section-title').getByText(title, { exact: true }),
    })
    .first()
}

module.exports = {
  VIEWPORT,
  byName,
  byNameLoose,
  tab,
  waitDock,
  openHomeChatOptions,
  openCreateCatalog,
  openHostChats,
  openProjectFromChat,
  gotoHost,
  prepareAndroidHost,
  dismissLegalReconsent,
  acceptLegalReconsent,
  assertNoLegalReconsentBlocking,
  readViteMode,
  visibleText,
  visibleHeading,
  waitManageSurface,
  assertChatsSearchInHead,
  assertChatsComposeInHead,
  waitChatsSurface,
  foregroundStudio,
  previewFrame,
  studioByName,
  helpPanel,
  waitHelpPanel,
  helpNavRow,
  openDisplayCast,
}
