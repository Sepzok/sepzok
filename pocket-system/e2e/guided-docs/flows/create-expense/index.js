// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { clickBracket, defineActions } = require('../_util.js')
const {
  byName,
  gotoHost,
  previewFrame,
  foregroundStudio,
  waitChatsSurface,
  dismissLegalReconsent,
  tab,
  waitDock,
  openCreateCatalog,
} = require('../host.js')
const {
  ensureCreateFootConfirmOpen,
  createFootConfirmAction,
} = require('../createFootConfirm.js')
const {
  createPageSteps,
  openChatTab,
  openMakeTab,
  openMakeStep,
  assertCreateTabStepLayout,
} = require('../createTabs.js')

const BRIEF_PROMPT = '记花销，能加一笔和看合计'
/** Same needles as `EMPTY_APP_WRITE_GATE_RE` in studioToolFailures.ts */
const EMPTY_APP_WRITE_GATE_RE = /Empty app: write plans\/1\.md|空应用先写 plans\/1\.md/

const FLOW_KEYS = [
  'studio.action.send',
  'chrome.createGuide.brief.start',
  'studio.newChat.confirm',
  'studio.createIm.lucky',
  'studio.createIm.pushIdeas',
  'studio.createIm.inspireClose',
  'studio.createIm.preview',
  'studio.createIm.plan',
  'studio.createIm.process',
  'studio.createPlan.stepsLabel',
  'studio.nav.back',
  'chrome.inUse.draftHint',
  'chrome.apps.edit',
  'studio.chat.open',
  'library.apps.defaultName',
  'studio.createPlan.edit',
  'studio.createPlan.ok',
  'studio.createPlan.start',
  'studio.createPlan.autoMakeAccept',
  'studio.createPlan.metaGroup',
  'studio.createPlan.openPreview',
  'studio.createPlan.pinTitle',
  'studio.tip.firstSuccessPin.add',
  'studio.tip.firstSuccessPin.pack',
  'studio.menu.packApk',
  'studio.menu.stop',
  'studio.rail.capture',
  'studio.preview.openApp',
  'studio.tip.firstSuccessPin.later',
  'studio.tip.firstSuccessModify.dismiss',
  'studio.continue.action',
  'studio.continue.dismiss',
  'studio.capture.title',
  'studio.capture.cancel',
  'chrome.common.close',
]

for (const key of FLOW_KEYS) assertKeyInBothLocales(key)

/**
 * Query only installs the scripted LLM. User still opens Create from the dock.
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 * @param {{ origin: string }} ctx
 * @param {Record<string, string>} [extra]
 */
async function openCreateFromHome(page, locale, ctx, extra) {
  await gotoHost(page, ctx.origin, {
    locale,
    auth: 'session',
    extra: { 'pocket-create-replay': 'expense-v1', ...(extra || {}) },
  })
  await waitDock(page, locale)
  await page.waitForFunction(
    () => window.__sepzokHostProbe?.createReplayActive?.() === true,
    null,
    { timeout: 20_000 },
  )
  const sheet = page.locator('.studio-create-sheet').filter({ visible: true })
  if (await sheet.count()) {
    throw new Error('create e2e: LLM fixture must not open Studio')
  }
  // Dock has no create slot — open chats list then「新对话」.
  await openCreateCatalog(page)
  if (page.__androidSurface) {
    const covering = await page.evaluate(() =>
      [...document.querySelectorAll('.studio-create-sheet')].some((el) => {
        const st = getComputedStyle(el)
        if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) {
          return false
        }
        const r = el.getBoundingClientRect()
        return r.width > 2 && r.height > 2
      }),
    )
    if (covering) {
      const back = page.locator('.page-back').filter({ visible: true }).first()
      if (await back.count()) await back.click()
    }
  }
  const newChat = page.locator('[data-guide-target="new-chat"]').filter({ visible: true })
  await newChat.first().waitFor({ state: 'visible', timeout: 15_000 })
  await newChat.first().click()
  if (page.__androidSurface) {
    const archive = byName(
      page,
      hostCopy(locale, 'studio.newChat.confirm'),
    ).first()
    await page.waitForTimeout(500)
    if (await archive.isVisible().catch(() => false)) await archive.click()
  }
  await page
    .locator('[data-testid="create-work-sheet"]')
    .waitFor({ state: 'visible', timeout: 30_000 })
  await assertCreateOpensOnChat(page, 'new chat')
}

/**
 * Blank create opens the idea dialog. The four plugin keys wait for a reply.
 * @param {import('playwright').Page} page
 * @param {string} label
 */
async function assertCreateOpensOnChat(page, label) {
  const root = foregroundStudio(page)
  await assertNoCreateSurfaceTabs(page, label)
  const ideaModal = page.locator(
    '.sepzok-companion-page-modal[data-page-id="light-app-idea"]',
  )
  const ideaTab = page.locator('[data-testid="create-open-idea"]').filter({
    visible: true,
  })
  // Proactive idea companion modal counts as opening on the idea stage.
  const modalVisible = await ideaModal
    .waitFor({ state: 'visible', timeout: 8_000 })
    .then(() => true)
    .catch(() => false)
  if (!modalVisible) {
    const dump = await page.evaluate(() => {
      const sheet = document.querySelector('[data-testid="create-work-sheet"]')
      const chrome = document.querySelector(
        '[data-testid="sepzok-companion-chrome"]',
      )
      return {
        createPage: sheet?.getAttribute('data-create-page'),
        chrome: Boolean(chrome),
        chromeStage: chrome?.getAttribute('data-stage') ?? null,
        chromeModal: chrome?.getAttribute('data-modal') ?? null,
        modal: Boolean(
          document.querySelector('[data-testid="sepzok-companion-page-modal"]'),
        ),
        openIdeaCount: document.querySelectorAll(
          '[data-testid="create-open-idea"]',
        ).length,
        processDock: Boolean(
          document.querySelector('[data-testid="create-process-dock"]'),
        ),
        pageTabs: Boolean(
          document.querySelector('[data-testid="create-page-tabs"]'),
        ),
        pageSteps: Boolean(
          document.querySelector('[data-testid="create-page-steps"]'),
        ),
      }
    })
    await openChatTab(root)
    const chatSelected =
      (await root
        .locator('[data-testid="create-open-chat"]')
        .getAttribute('aria-selected')) === 'true'
    if (!chatSelected) {
      throw new Error(
        `create e2e (${label}): chat tab not selected: ${JSON.stringify(dump)}`,
      )
    }
    if (await createPageSteps(root).isVisible().catch(() => false)) {
      throw new Error(
        `create e2e (${label}): make steps visible on chat tab: ${JSON.stringify(dump)}`,
      )
    }
  }
  if (!modalVisible && (await ideaTab.count()) > 0) {
    await openMakeTab(root)
    const pressed = await ideaTab.first().getAttribute('aria-pressed')
    if (pressed !== 'true') {
      throw new Error(
        `create e2e (${label}): expected idea step on make tab, aria-pressed=${pressed}`,
      )
    }
    await openChatTab(root)
  } else if (!modalVisible && (await ideaTab.count()) === 0) {
    await openChatTab(root)
  }
  const processTab = root.locator('[data-testid="create-open-process"]')
  if (
    (await processTab.count()) > 0 &&
    (await processTab.getAttribute('aria-pressed')) === 'true' &&
    !modalVisible
  ) {
    throw new Error(`create e2e (${label}): process page selected; main path is idea`)
  }
  // Empty create lands on the conversation page with「找灵感」. CreateIdeaWorkbench
  // stays mounted on the idea peer but hidden until inspire opens (`ideaScopeOpen`);
  // do not wait for create-idea-bench visibility here. Spark / chips appear after
  // `ensureIdeaScopeOpen`.
  const ideaReady = root
    .locator(
      '[data-testid="create-idea-brief"], [data-testid="create-idea-spot"]',
    )
    .first()
  await ideaReady.waitFor({ state: 'visible', timeout: 15_000 })
}

/**
 * Idea/plan/preview companion modals cover the foot — close before typing.
 * @param {import('playwright').Page} page
 */
async function dismissCompanionPageModal(page) {
  const modal = page.locator('[data-testid="sepzok-companion-page-modal"]')
  if (!(await modal.isVisible().catch(() => false))) return
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.evaluate(() => {
      const btn = document.querySelector(
        '[data-testid="sepzok-companion-close-page"]',
      )
      if (btn instanceof HTMLElement) {
        btn.click()
        return
      }
      const backdrop = document.querySelector(
        '[data-testid="sepzok-companion-page-modal"]',
      )
      if (backdrop instanceof HTMLElement) backdrop.click()
    })
    const gone = await modal
      .waitFor({ state: 'hidden', timeout: 3_000 })
      .then(() => true)
      .catch(() => false)
    if (gone && !(await modal.isVisible().catch(() => false))) return
    await page.waitForTimeout(150)
  }
  if (await modal.isVisible().catch(() => false)) {
    throw new Error(
      'create-expense: companion modal stayed open after close',
    )
  }
}

/**
 * Idea / plan / preview gate the textarea until the user opens input.
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} [locale]
 */
async function revealCreateComposer(page, locale) {
  await dismissCompanionPageModal(page)
  const root = foregroundStudio(page)
  const composer = root.locator('.studio-create-sheet-foot textarea').first()
  // Voice-first foot: switch to keyboard so the textarea is the live control.
  const keyboard = locale
    ? hostCopy(locale, 'studio.composer.keyboard')
    : hostCopy('zh-CN', 'studio.composer.keyboard')
  const toggle = root.locator(
    '.studio-create-sheet-foot .voice-first-composer-toggle',
  )
  if (await toggle.count()) {
    const label = (await toggle.first().getAttribute('aria-label')) || ''
    if (label === keyboard || /键盘|Keyboard/i.test(label)) {
      await toggle.first().click({ force: true })
    }
  }
  if (await composer.isVisible().catch(() => false)) return
  const labels = locale
    ? [hostCopy(locale, 'studio.createIm.extraNotes')]
    : [
        hostCopy('zh-CN', 'studio.createIm.extraNotes'),
        hostCopy('en', 'studio.createIm.extraNotes'),
      ]
  for (const notes of labels) {
    const btn = byName(page, notes).first()
    if (await btn.isVisible().catch(() => false)) {
      await btn.click()
      await composer.waitFor({ state: 'visible', timeout: 15_000 })
      return
    }
  }
  // Idea page opens the composer via effect; wait before falling back.
  try {
    await composer.waitFor({ state: 'visible', timeout: 8_000 })
    return
  } catch {
    /* fall through */
  }
  const fallback = byName(page, labels[0]).first()
  await fallback.waitFor({ state: 'visible', timeout: 15_000 })
  await fallback.click()
  await composer.waitFor({ state: 'visible', timeout: 15_000 })
}

/**
 * @param {import('playwright').Page} page
 * @param {string} [label]
 */
async function assertNoCreateSurfaceTabs(page, label) {
  const root = foregroundStudio(page)
  const leftover = await root.evaluate((host) =>
    [
      'create-surface-switch',
      'create-surface-chat',
      'create-surface-plan',
      'create-surface-preview',
      'create-surface-pager',
    ].filter((id) => host.querySelector(`[data-testid="${id}"]`)),
  )
  if (leftover.length) {
    throw new Error(
      `create-expense: ${label || 'create'} still has ${leftover.join(', ')}`,
    )
  }
}

/**
 * @param {import('playwright').Page} page
 * @param {string} text
 */
async function typeCreateComposer(page, text, locale) {
  await revealCreateComposer(page, locale)
  const box = foregroundStudio(page).locator('.studio-create-sheet-foot textarea').first()
  await box.waitFor({ state: 'visible', timeout: 20_000 })
  await box.click({ timeout: 8_000 })
  // Playwright fill updates React controlled value (composerDraftRef). Native
  // setter / pressSequentially can leave the ref empty so send no-ops.
  await box.fill(text, { force: true, timeout: 8_000 })
  const value = await box.inputValue()
  if (value !== text) {
    throw new Error(`create e2e: composer has "${value}", want "${text}"`)
  }
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 * @param {{ origin: string }} ctx
 */
async function prepareEmptyCreate(page, locale, ctx, extra) {
  await openCreateFromHome(page, locale, ctx, extra)
  // Idea-page landing. send-brief types notes, waits for「开始制作」, then makes.
  const root = foregroundStudio(page)
  await root
    .locator('[data-testid="create-idea-brief"]')
    .waitFor({ state: 'visible', timeout: 15_000 })
  await root
    .locator('[data-testid="create-inspire-open"]')
    .waitFor({ state: 'visible', timeout: 10_000 })
  return { locale }
}

/**
 * Idea page: click send (draft already typed) → wait for「开始制作」(do not click).
 * Inspire spot mixes are previewOnly and do not drive expense-v1.
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 * @returns {Promise<import('playwright').Locator>} start-making button
 */
async function clickSendUntilStartMaking(page, locale) {
  const start = hostCopy(locale, 'chrome.createGuide.brief.start')
  const send = hostCopy(locale, 'studio.action.send')
  const sendBtn = byName(page, send).first()
  try {
    await sendBtn.waitFor({ state: 'visible', timeout: 8_000 })
  } catch (err) {
    const snap = await page.evaluate(() => {
      const fg = document.querySelector(
        '.studio-session-host[data-park-mode="foreground"]',
      )
      const ta = fg?.querySelector(
        '.studio-create-sheet-foot textarea.voice-first-composer-input, .studio-create-sheet-foot textarea',
      )
      return {
        value: ta && 'value' in ta ? String(ta.value) : null,
        placeholder: ta?.getAttribute('placeholder'),
        wrap: fg?.querySelector('.voice-first-composer-wrap')?.className,
        trail: (
          fg?.querySelector('.voice-first-composer-trail')?.innerText || ''
        ).slice(0, 80),
      }
    })
    throw new Error(
      `create-expense: send chip missing after fill (draft not stuck)\n${JSON.stringify(snap, null, 2)}\n${err}`,
    )
  }
  await sendBtn.click()
  // Idea-page「开始制作」, or companion four keys after the reply (dismissed modal path).
  const ideaReady = await page
    .waitForFunction(() => {
      const fg = document.querySelector(
        '.studio-session-host[data-park-mode="foreground"]',
      )
      const text = fg?.innerText || ''
      if (text.includes('记花销')) return true
      const start = [...(fg?.querySelectorAll('button') || [])].some(
        (b) =>
          b.getClientRects().length > 0 &&
          /开始制作|Start making/.test((b.innerText || '').trim()),
      )
      if (start) return true
      const makeTab = fg?.querySelector('[data-testid="create-open-make"]')
      if (
        makeTab instanceof HTMLElement &&
        makeTab.getAttribute('aria-selected') !== 'true'
      ) {
        makeTab.click()
      }
      const planKey = fg?.querySelector('[data-testid="create-open-plan"]')
      if (planKey && planKey.getClientRects().length > 0) return true
      return window.__sepzokHostProbe?.studioAppMeta?.()?.createPlanUsable === true
    }, null, { timeout: 60_000 })
    .then(() => true)
    .catch(() => false)
  const executeLabel = hostCopy(locale, 'studio.createIm.execute')
  const executeBtn = foregroundStudio(page)
    .locator('[data-testid="create-idea-spot"]')
    .getByRole('button', { name: executeLabel, exact: true })
  const startBtn = byName(page, start).first()
  const planKeyRoot = foregroundStudio(page)
  await openMakeTab(planKeyRoot)
  const planKey = planKeyRoot
    .locator('[data-testid="create-open-plan"]')
    .filter({ visible: true })
    .first()
  const executeReady = await executeBtn
    .waitFor({ state: 'visible', timeout: ideaReady ? 8_000 : 1_000 })
    .then(() => true)
    .catch(() => false)
  const startReady =
    !executeReady &&
    ideaReady &&
    (await startBtn
      .waitFor({ state: 'visible', timeout: 8_000 })
      .then(() => true)
      .catch(() => false))
  const planKeyReady =
    !executeReady &&
    !startReady &&
    (await planKey
      .waitFor({ state: 'visible', timeout: ideaReady ? 8_000 : 1_000 })
      .then(() => true)
      .catch(() => false))
  const cta = executeReady
    ? executeBtn
    : startReady
      ? startBtn
      : planKeyReady
        ? planKey
        : null
  const ctaLabel = executeReady
    ? executeLabel
    : startReady
      ? start
      : 'create-open-plan'
  if (!cta) {
    const dump = await page.evaluate(() => {
      const fg = document.querySelector(
        '.studio-session-host[data-park-mode="foreground"]',
      )
      const probe = window.__sepzokHostProbe
      return {
        brief: Boolean(
          fg?.querySelector('[data-testid="create-idea-brief"]')?.getClientRects()
            .length,
        ),
        inspireOpen: !fg
          ?.querySelector('.studio-idea-bench-slot')
          ?.hasAttribute('hidden'),
        buttons: [...(fg?.querySelectorAll('button') || [])]
          .filter((b) => b.getClientRects().length > 0)
          .map((b) => (b.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40))
          .filter(Boolean)
          .slice(0, 40),
        foot: (
          fg?.querySelector('.studio-create-im-commands')?.innerText || ''
        ).slice(0, 200),
        body: (fg?.innerText || '').slice(0, 800),
        replay: probe?.createReplayActive?.() === true,
        meta: probe?.studioAppMeta?.(),
        freeze: window.__ideaFreezeLog || null,
        errors: (probe?.studioToolFailures?.() || []).slice(0, 5),
        soft: [
          ...(fg?.querySelectorAll('.bubble-hint, .notice, .composer-error') ||
            []),
        ]
          .slice(0, 6)
          .map((el) => (el.textContent || '').trim().slice(0, 160)),
      }
    })
    const fs = require('node:fs')
    fs.writeFileSync('/tmp/ce-brief-dump.json', JSON.stringify(dump, null, 2))
    await page.screenshot({ path: '/tmp/ce-brief-fail.png', fullPage: true }).catch(() => {})
    throw new Error(
      `create-expense: Start making missing after brief send\n${JSON.stringify(dump, null, 2)}`,
    )
  }
  if (ctaLabel !== 'create-open-plan') {
    await page.waitForFunction(
      (name) => {
        const el = [...document.querySelectorAll('button')].find(
          (row) => row.innerText.trim() === name && row.offsetParent,
        )
        return Boolean(el && !el.disabled)
      },
      ctaLabel,
      { timeout: 15_000 },
    )
  }
  return cta
}

/**
 * Idea page: type → send → wait for「开始制作」(do not click start).
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 * @param {string} [prompt]
 * @returns {Promise<import('playwright').Locator>}
 */
async function sendBriefNotesUntilStartMaking(
  page,
  locale,
  prompt = BRIEF_PROMPT,
) {
  await typeCreateComposer(page, prompt, locale)
  return clickSendUntilStartMaking(page, locale)
}

/**
 * Idea page: send brief notes then click「开始制作」.
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 * @param {string} [prompt]
 */
async function startMakingFromBriefNotes(page, locale, prompt = BRIEF_PROMPT) {
  const startBtn = await sendBriefNotesUntilStartMaking(page, locale, prompt)
  await startBtn.click()
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 * @param {{ origin: string }} ctx
 * @param {string} lucky
 * @param {Record<string, string>} [extra]
 */
/**
 * @param {import('playwright').Page} page
 */
/**
 * Type amount/note into the expense preview (do not submit).
 * Soft-copyright stills need the filled fields visible.
 * @param {import('playwright').Page} page
 */
async function typeExpensePreviewFields(page) {
  const frame = previewFrame(page)
  await frame.locator('#amount').waitFor({ state: 'visible', timeout: 30_000 })
  await frame.locator('#amount').fill('12')
  const note = frame.locator('#note')
  if (await note.count()) {
    await note.fill('咖啡')
  }
  const amountVal = await frame.locator('#amount').inputValue()
  if (amountVal !== '12') {
    throw new Error(`create-expense: amount field wants 12, got "${amountVal}"`)
  }
}

/**
 * Submit the expense preview form and wait for 合计 12.
 * @param {import('playwright').Page} page
 */
async function submitExpensePreview(page) {
  const frame = previewFrame(page)
  const posted = await frame.locator('#add-form').evaluate((form) => {
    if (!(form instanceof HTMLFormElement)) {
      return { ok: false, sum: '', amount: '' }
    }
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    const amount = form.querySelector('#amount')
    const sum = form.ownerDocument.getElementById('sum')
    return {
      ok: true,
      sum: sum?.textContent || '',
      amount: amount instanceof HTMLInputElement ? amount.value : '',
    }
  })
  const sum = frame.locator('#sum')
  if (posted.sum.includes('12')) return
  try {
    await sum.filter({ hasText: '12' }).waitFor({ timeout: 8_000 })
  } catch (err) {
    const text = await sum.innerText().catch(() => '?')
    throw new Error(
      `create-expense: #sum is "${text}" after add (amount=${posted.amount})\n${err}`,
    )
  }
}

/**
 * Eval inside sandboxed `/live/` under native `/preview-frame`.
 * Parent contentDocument is opaque (no allow-same-origin).
 * @param {{ evalInLiveEntry?: (expr: string) => Promise<any>, eval: (expr: string) => Promise<any> }} preview
 * @param {string} expression
 */
async function evalNativeLiveEntry(preview, expression) {
  if (typeof preview.evalInLiveEntry === 'function') {
    return preview.evalInLiveEntry(expression)
  }
  // Older shim: try parent (will miss #amount) then fail loudly.
  return preview.eval(expression)
}

/**
 * Type amount/note in native isolate `/live/` (do not submit).
 * @param {{ evalInLiveEntry?: (expr: string) => Promise<any>, eval: (expr: string) => Promise<any>, close: () => void }} preview
 */
async function typeExpensePreviewViaNativeCdp(preview) {
  const typed = await evalNativeLiveEntry(
    preview,
    `(() => {
    const amount = document.querySelector('#amount')
    if (!(amount instanceof HTMLInputElement) && !(amount instanceof HTMLTextAreaElement)) {
      return { ok: false, error: 'missing #amount', href: location.href }
    }
    const note = document.querySelector('#note')
    const setVal = (el, value) => {
      const proto = Object.getPrototypeOf(el)
      const desc = Object.getOwnPropertyDescriptor(proto, 'value')
      if (desc && desc.set) desc.set.call(el, value)
      else el.value = value
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
    }
    setVal(amount, '12')
    if (note instanceof HTMLInputElement || note instanceof HTMLTextAreaElement) {
      setVal(note, '咖啡')
    }
    return {
      ok: true,
      amount: amount.value,
      note:
        note instanceof HTMLInputElement || note instanceof HTMLTextAreaElement
          ? note.value
          : '',
    }
  })()`,
  )
  if (!typed || typed.ok !== true || typed.amount !== '12') {
    throw new Error(
      `create-expense: native preview type failed: ${JSON.stringify(typed)}`,
    )
  }
}

/**
 * Submit expense form in native isolate `/live/` and wait for 合计 12.
 * @param {{ evalInLiveEntry?: (expr: string) => Promise<any>, eval: (expr: string) => Promise<any>, close: () => void }} preview
 */
async function submitExpensePreviewViaNativeCdp(preview) {
  const sum = await evalNativeLiveEntry(
    preview,
    `(() => {
    const form = document.querySelector('#add-form')
    const amount = document.querySelector('#amount')
    if (form instanceof HTMLFormElement) {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    }
    const sumEl = document.getElementById('sum')
    return {
      ok: true,
      sum: sumEl?.textContent || '',
      amount:
        amount instanceof HTMLInputElement || amount instanceof HTMLTextAreaElement
          ? amount.value
          : '',
    }
  })()`,
  )
  if (!sum || sum.ok !== true) {
    throw new Error(
      `create-expense: native preview submit failed: ${JSON.stringify(sum)}`,
    )
  }
  if (String(sum.sum || '').includes('12')) return
  for (let i = 0; i < 20; i += 1) {
    await new Promise((r) => setTimeout(r, 200))
    const again = await evalNativeLiveEntry(
      preview,
      `document.getElementById('sum')?.textContent || ''`,
    )
    if (String(again || '').includes('12')) return
  }
  throw new Error(
    `create-expense: native preview #sum is "${sum.sum}" after add (amount=${sum.amount})`,
  )
}

/**
 * Fill + submit expense form inside the native `/preview-frame` WebView (isolate).
 * @param {{ evalInLiveEntry?: (expr: string) => Promise<any>, eval: (expr: string) => Promise<any>, close: () => void }} preview
 */
async function fillExpensePreviewViaNativeCdp(preview) {
  await typeExpensePreviewViaNativeCdp(preview)
  await submitExpensePreviewViaNativeCdp(preview)
}

/**
 * @param {import('playwright').Page} page
 * @returns {Promise<{ evalInLiveEntry?: (expr: string) => Promise<any>, eval: (expr: string) => Promise<any>, close: () => void } | null>}
 */
async function connectAndroidLivePreview(page) {
  const connect = page.__androidConnectLivePreview
  if (typeof connect !== 'function') {
    throw new Error(
      'create-expense: android page shim missing __androidConnectLivePreview',
    )
  }
  return connect()
}

async function fillExpensePreview(page) {
  if (page.__androidSurface) {
    const live = await page.evaluate(() => {
      const iframe = document.querySelector(
        '.studio-session-host[data-park-mode="foreground"] iframe.preview-frame',
      )
      try {
        return Boolean(iframe?.contentDocument?.querySelector('#amount'))
      } catch {
        return false
      }
    })
    if (!live) {
      let preview = await connectAndroidLivePreview(page)
      if (!preview) {
        // PreviewFrame may have hidden the overlay; ask host to remount.
        await page.evaluate(() => {
          const slot = document.querySelector('.preview-native-slot')
          const r = slot?.getBoundingClientRect()
          const token = window.__sepzokHostBridgeToken
          const meta = window.__sepzokHostProbe?.studioAppMeta?.()
          const android = window.SepzokAndroid
          if (
            !slot ||
            !r ||
            r.width < 2 ||
            !meta?.id ||
            !token ||
            !android?.studioAgentRpc
          ) {
            return false
          }
          android.studioAgentRpc(
            token,
            'previewShow',
            JSON.stringify({
              appId: meta.id,
              entry: 'index.html',
              left: r.left,
              top: r.top,
              width: r.width,
              height: r.height,
              cssWidth: 390,
              cssHeight: 844,
              viewportWidth: window.innerWidth,
              viewportHeight: window.innerHeight,
              bezel: true,
            }),
          )
          return true
        })
        await new Promise((r) => setTimeout(r, 500))
        preview = await connectAndroidLivePreview(page)
      }
      if (!preview) {
        throw new Error(
          'create-expense: android isolate preview WebView (/preview-frame) not mounted',
        )
      }
      try {
        const deadline = Date.now() + 30_000
        while (Date.now() < deadline) {
          const ready = await evalNativeLiveEntry(
            preview,
            `Boolean(document.querySelector('#amount'))`,
          ).catch(() => false)
          if (ready) break
          await new Promise((r) => setTimeout(r, 250))
        }
        await fillExpensePreviewViaNativeCdp(preview)
        return
      } finally {
        preview.close()
      }
    }
  }
  await typeExpensePreviewFields(page)
  await submitExpensePreview(page)
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 * @param {{ origin: string }} ctx
 * @param {string} lucky
 * @param {Record<string, string>} [extra]
 */
async function prepareIdeaCreate(page, locale, ctx, _lucky, extra) {
  await openCreateFromHome(page, locale, ctx, extra)
  const { ensureIdeaScopeOpen } = require('../create-idea/pickIdeaScope.js')
  await ensureIdeaScopeOpen(page, locale)
  const execute = hostCopy(locale, 'studio.createIm.execute')
  await byName(page, execute).waitFor({ state: 'visible', timeout: 20_000 })
  return { locale }
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function copy(locale) {
  return (key) => hostCopy(locale, key)
}

/**
 * Create dialog is the transcript. Preview toggle hides the device over the list.
 * @param {import('playwright').Page} page
 * @param {string} previewLabel
 */
const TRANSCRIPT_SEL = '.studio-create-sheet'

async function closeCreateDrawer(page) {
  const closed = await page.evaluate(() => {
    const host = document.querySelector(
      '.studio-session-host[data-park-mode="foreground"]',
    )
    const rootEl = host || document
    const btn = [...rootEl.querySelectorAll('[data-testid="create-drawer-close"]')].find(
      (node) => node instanceof HTMLElement && node.getClientRects().length > 0,
    )
    if (!(btn instanceof HTMLElement)) return false
    btn.click()
    return true
  })
  if (!closed) return
  await page.waitForFunction(() => {
    const host = document.querySelector(
      '.studio-session-host[data-park-mode="foreground"]',
    )
    const rootEl = host || document
    return !rootEl.querySelector(
      '[data-testid="create-plan-drawer"], [data-testid="create-process-drawer"]',
    )
  }, undefined, { timeout: 8_000 })
}

async function openCreatePlanDrawer(page) {
  const root = foregroundStudio(page)
  await openMakeStep(root, 'plan')
  const planTab = root.locator('[data-testid="create-open-plan"]')
  const onPlanPage = await page.evaluate(() => {
    const fg = document.querySelector(
      '.studio-session-host[data-park-mode="foreground"]',
    )
    const sheet = fg?.querySelector('.studio-create-sheet')
    return sheet?.getAttribute('data-create-page') === 'plan'
  })
  if (!onPlanPage) {
    await closeCreateDrawer(page)
    await planTab.waitFor({ state: 'visible', timeout: 20_000 })
    await planTab.click()
  }
  const drawer = root.locator('[data-testid="create-plan-drawer"]')
  const planPage = root.locator('[data-testid="create-plan-page"]')
  const planPin = root.locator('[data-testid="create-plan-pin"]')
  const opened =
    (await drawer.isVisible().catch(() => false)) ||
    (await planPage.isVisible().catch(() => false)) ||
    (await planPin.isVisible().catch(() => false))
  if (opened) {
    // Foot confirm/accept only mount when data-create-page=plan.
    await page.waitForFunction(() => {
      const fg = document.querySelector(
        '.studio-session-host[data-park-mode="foreground"]',
      )
      return (
        fg?.querySelector('.studio-create-sheet')?.getAttribute('data-create-page') ===
        'plan'
      )
    }, undefined, { timeout: 10_000 })
    return
  }
  await drawer.waitFor({ state: 'visible', timeout: 10_000 })
}

async function openCreateProcessDrawer(page) {
  const root = foregroundStudio(page)
  const drawer = root.locator('[data-testid="create-process-drawer"]')
  if (await drawer.isVisible().catch(() => false)) return
  const processPage = root.locator('[data-testid="create-process-page"]')
  if (await processPage.isVisible().catch(() => false)) return
  const processLog = root.locator('[data-testid="create-stage-process-log"]')
  if (await processLog.isVisible().catch(() => false)) return
  // Base chat already showing user/assistant bubbles — no process drawer.
  const bubbles = root.locator(
    '.studio-create-sheet .bubble-user, .studio-create-sheet .studio-im-transcript',
  )
  if (await bubbles.first().isVisible().catch(() => false)) return
  await closeCreateDrawer(page)
  await dismissCompanionPageModal(page)
  if (await processPage.isVisible().catch(() => false)) return
  if (await bubbles.first().isVisible().catch(() => false)) return
  const btn = root.locator('[data-testid="create-open-process"]')
  await btn.waitFor({ state: 'visible', timeout: 20_000 })
  await btn.click()
  // Process may be a peer page (not a drawer) after the create page tabs.
  const opened =
    (await drawer.isVisible().catch(() => false)) ||
    (await processPage.isVisible().catch(() => false)) ||
    (await processLog.isVisible().catch(() => false)) ||
    (await bubbles.first().isVisible().catch(() => false))
  if (opened) return
  await processPage.waitFor({ state: 'visible', timeout: 10_000 })
}

async function closeCreateChatCover(page) {
  await closeCreateDrawer(page)
}

async function revealCreateTranscript(page, previewLabel, opts = {}) {
  void previewLabel
  const root = foregroundStudio(page)
  const sheet = root.locator(TRANSCRIPT_SEL)
  try {
    await sheet.waitFor({ state: 'visible', timeout: 20_000 })
  } catch (err) {
    const text = (await page.locator('body').innerText()).slice(0, 1200)
    throw new Error(`create-expense: create dialog did not show\n${text}\n${err}`)
  }
  await dismissLegalReconsent(page)
  const invite = root.locator('[data-testid="create-stage-invite"]')
  if (await invite.isVisible().catch(() => false)) {
    if (!opts.skipComposerCheck) {
      await assertCreateComposerInsideSheet(page)
      await assertComposerSurvivesWideFootChips(page)
    }
    return
  }
  const processLog = root.locator('[data-testid="create-stage-process-log"]')
  if (await processLog.isVisible().catch(() => false)) {
    await processLog.locator('.studio-im-transcript').first().waitFor({
      state: 'attached',
      timeout: 15_000,
    })
    if (!opts.skipComposerCheck) {
      await assertCreateComposerInsideSheet(page)
      await assertComposerSurvivesWideFootChips(page)
    }
    return
  }
  // Main path is chat + idea spark — idea step only exists on the make tab.
  const ideaPressed =
    (await openMakeTab(root).then(() =>
      root.locator('[data-testid="create-open-idea"]').getAttribute('aria-pressed'),
    )) === 'true'
  await openChatTab(root)
  const onIdea =
    ideaPressed ||
    (await root.locator('.bubble-idea, .studio-create-im-spark').first().isVisible().catch(() => false))
  if (onIdea) {
    if (!opts.skipComposerCheck) {
      await assertCreateComposerInsideSheet(page)
      await assertComposerSurvivesWideFootChips(page)
    }
    return
  }
  const processBtn = root.locator('[data-testid="create-open-process"]')
  if (await processBtn.isVisible().catch(() => false)) {
    await openCreateProcessDrawer(page)
    // Process may land as peer page, drawer, or stage log — not only process-page.
    const processSurface = root.locator(
      '[data-testid="create-process-page"], [data-testid="create-process-drawer"], [data-testid="create-stage-process-log"]',
    )
    await processSurface.first().waitFor({
      state: 'visible',
      timeout: 15_000,
    })
  }
  if (!opts.skipComposerCheck) {
    await assertCreateComposerInsideSheet(page)
    await assertComposerSurvivesWideFootChips(page)
  }
}

/**
 * Preview is companion modal; closing dismisses it.
 * @param {import('playwright').Page} page
 * @param {string} previewLabel
 */
async function closeCreatePreview(page, previewLabel) {
  void previewLabel
  await dismissCompanionPageModal(page)
  await closeCreateDrawer(page)
}

async function openCreateLookPreview(page, t) {
  void t
  await dismissLegalReconsent(page)
  const modalPreview = foregroundStudio(page).locator(
    '[data-testid="sepzok-companion-page-modal"][data-page-id="light-app-preview"]',
  )
  if (!(await modalPreview.isVisible().catch(() => false))) {
    const opened = await openCreatePreviewPage(page)
    if (!opened) {
      const dump = await page.evaluate(() => {
        const host =
          document.querySelector(
            '.studio-session-host[data-park-mode="foreground"]',
          ) || document
        const btns = [
          ...host.querySelectorAll(
            '[data-testid="create-open-preview"], [data-testid="create-page-steps"] button',
          ),
        ]
        return {
          createPage: host
            .querySelector('[data-testid="create-work-sheet"]')
            ?.getAttribute('data-create-page'),
          occupancy: host
            .querySelector('[data-testid="create-work-stage"]')
            ?.getAttribute('data-occupancy'),
          preview: btns.map((el) => ({
            tid: el.getAttribute('data-testid'),
            pressed: el.getAttribute('aria-pressed'),
            disabled: el instanceof HTMLButtonElement ? el.disabled : null,
            visible: el.getClientRects().length > 0,
            text: (el.innerText || el.getAttribute('aria-label') || '')
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 24),
          })),
        }
      })
      throw new Error(
        `create-expense: could not open preview companion modal ${JSON.stringify(dump)}`,
      )
    }
  }
  await modalPreview.waitFor({ state: 'visible', timeout: 20_000 })
  const pane = modalPreview.locator(
    '[data-testid="create-preview-pane"]:not([hidden])',
  )
  // Making can finish disk writes before the companion pane mounts.
  await pane.first().waitFor({ state: 'visible', timeout: 60_000 })
  // Prefab/trial glass can leave form controls attached but not hittable.
  const amount = previewFrame(page).locator('#amount')
  if (await amount.count()) {
    await amount.first().waitFor({ state: 'visible', timeout: 30_000 }).catch(() => {})
  }
}

async function waitCreatePlanPin(page) {
  const root = foregroundStudio(page)
  const pin = root.locator('[data-testid="create-plan-pin"]')
  if (await pin.isVisible().catch(() => false)) {
    return pin
  }
  await openMakeTab(root)
  const btn = root.locator('[data-testid="create-open-plan"]')
  if (await btn.isVisible().catch(() => false)) {
    await openCreatePlanDrawer(page)
  }
  await pin.waitFor({ state: 'visible', timeout: 60_000 })
  return pin
}

async function dumpCreateToolFailures(page) {
  return page.evaluate(() => {
    const probe = window.__sepzokHostProbe
    const files = probe?.studioPlanFiles?.() || {}
    const fg = document.querySelector(
      '.studio-session-host[data-park-mode="foreground"]',
    )
    const transcript = fg?.querySelector('.studio-im-transcript')
    return {
      replay: probe?.createReplayActive?.() === true,
      planPaths: Object.keys(files),
      taskHead: String(files['plans/1.md'] || '').slice(0, 400),
      failures: (probe?.studioToolFailures?.() || []).slice(0, 8),
      processText: String(transcript?.textContent || '').slice(0, 2000),
      busy: transcript?.getAttribute('aria-busy') || null,
    }
  })
}

async function assertNoEmptyAppWriteGate(page) {
  const dump = await dumpCreateToolFailures(page)
  const hits = (dump.failures || []).filter((row) =>
    EMPTY_APP_WRITE_GATE_RE.test(String((row && row.error) || '')),
  )
  if (hits.length) {
    throw new Error(
      `create: wrote app files before a usable plans/1.md\n${JSON.stringify(
        { hits, processText: dump.processText, planPaths: dump.planPaths },
        null,
        2,
      )}`,
    )
  }
  if (EMPTY_APP_WRITE_GATE_RE.test(String(dump.processText || ''))) {
    throw new Error(
      `create: process shows empty-app write block\n${String(dump.processText).slice(0, 800)}`,
    )
  }
}

async function waitFnValue(page, fn, arg, options) {
  const got = await page.waitForFunction(fn, arg, options)
  if (got && typeof got.jsonValue === 'function') return await got.jsonValue()
  return got
}

async function assertExpenseTaskPlanFile(page) {
  await assertNoEmptyAppWriteGate(page)
  try {
    await page.waitForFunction(
      () => {
        const probe = window.__sepzokHostProbe
        const files = probe?.studioPlanFiles?.() || {}
        const task = String(files['plans/1.md'] || '')
        if (
          task.includes('加一笔') &&
          task.includes('看合计') &&
          /- \[[ xX]\]/.test(task)
        ) {
          return true
        }
        // Pin text alone is not enough — appRef can lag React while the pin
        // still shows steps. Require probe meta or the mirrored plan file.
        const meta = probe?.studioAppMeta?.()
        const labels = Array.isArray(meta?.createPlanLabels)
          ? meta.createPlanLabels.map((row) => String(row || ''))
          : []
        return (
          meta?.createPlanUsable === true &&
          labels.some((row) => row.includes('加一笔')) &&
          labels.some((row) => row.includes('看合计'))
        )
      },
      null,
      { timeout: 60_000 },
    )
  } catch (err) {
    await assertNoEmptyAppWriteGate(page)
    const dump = await page.evaluate(() => {
      const probe = window.__sepzokHostProbe
      const files = probe?.studioPlanFiles?.() || {}
      const fg = document.querySelector(
        '.studio-session-host[data-park-mode="foreground"]',
      )
      const transcript = fg?.querySelector('.studio-im-transcript')
      const pin = fg?.querySelector('[data-testid="create-plan-pin"]')
      const composer = fg?.querySelector(
        '.studio-create-sheet-foot textarea',
      )
      return {
        replay: probe?.createReplayActive?.() === true,
        planPaths: Object.keys(files),
        taskHead: String(files['plans/1.md'] || '').slice(0, 400),
        failures: (probe?.studioToolFailures?.() || []).slice(0, 6),
        busy: transcript?.getAttribute('aria-busy') || null,
        pinText: (pin?.textContent || '').slice(0, 200),
        composer: composer && 'value' in composer ? String(composer.value || '') : '',
        userTurns: [...(transcript?.querySelectorAll('.studio-im-turn') || [])]
          .slice(0, 6)
          .map((node) => (node.textContent || '').slice(0, 80)),
      }
    })
    throw new Error(
      `create-expense: plans/1.md not ready\n${JSON.stringify(dump, null, 2)}\n${err}`,
    )
  }
  const snap = await page.evaluate(() => {
    const files = window.__sepzokHostProbe?.studioPlanFiles?.() || {}
    const meta = window.__sepzokHostProbe?.studioAppMeta?.() || null
    return {
      task: String(files['plans/1.md'] || ''),
      labels: Array.isArray(meta?.createPlanLabels) ? meta.createPlanLabels : [],
      usable: meta?.createPlanUsable === true,
    }
  })
  const task = snap.task
  const labelsJoined = snap.labels.join('\n')
  const hasSteps =
    (task.includes('加一笔') && task.includes('看合计')) ||
    (snap.usable &&
      snap.labels.some((row) => String(row).includes('加一笔')) &&
      snap.labels.some((row) => String(row).includes('看合计')))
  if (!hasSteps) {
    throw new Error(
      `create-expense: plans/1.md missing expense steps\n${task || labelsJoined}`,
    )
  }
  const placeholderSrc = task || labelsJoined
  if (
    placeholderSrc.includes('做出可玩的第一版') ||
    placeholderSrc.includes('空态') ||
    /^- \[.\] 入口/m.test(task) ||
    /^- \[.\] 第一版/m.test(task)
  ) {
    throw new Error(`create-expense: plans/1.md looks like a placeholder\n${task}`)
  }
  if (task && !/- \[[ xX]\]/.test(task) && !snap.usable) {
    throw new Error(`create-expense: plans/1.md is not a task list\n${task}`)
  }
}

async function waitCreatePlanAgentReady(page, opts = {}) {
  const timeout = typeof opts === 'number' ? opts : opts.timeout ?? 90_000
  const needles =
    typeof opts === 'object' && Array.isArray(opts.needles)
      ? opts.needles
      : ['加一笔', '看合计']
  await page.waitForFunction(
    (terms) => {
      const fg = document.querySelector(
        '.studio-session-host[data-park-mode="foreground"]',
      )
      // Prefer createPlan meta / plans file over sticky aria-busy. Do not scan
      // the whole studio body — idea cards also say「能加一笔和看合计」.
      const meta = window.__sepzokHostProbe?.studioAppMeta?.()
      const labels = Array.isArray(meta?.createPlanLabels)
        ? meta.createPlanLabels.map((row) => String(row || ''))
        : []
      if (
        meta?.createPlanUsable === true &&
        terms.every((term) => labels.some((row) => row.includes(term)))
      ) {
        return true
      }
      const pin = fg?.querySelector('[data-testid="create-plan-pin"]')
      if (pin) {
        const text = pin.textContent || ''
        if (terms.every((term) => text.includes(term))) return true
      }
      const files = window.__sepzokHostProbe?.studioPlanFiles?.() || {}
      const task = String(files['plans/1.md'] || '')
      if (terms.every((term) => task.includes(term))) return true
      const transcript = fg?.querySelector('.studio-im-transcript')
      if (transcript?.getAttribute('aria-busy') === 'true') return false
      return false
    },
    needles,
    { timeout },
  )
}

const PLAN_START_IN_PANEL =
  '[data-testid="create-foot-confirm"] [data-testid="create-plan-confirm"], [data-testid="create-foot-confirm-panel"] [data-testid="create-plan-auto-make-accept"]'

async function waitCreatePlanConfirmReady(page, timeout = 90_000) {
  await ensureCreateFootConfirmOpen(page)
  await page.waitForFunction(
    (sel) => {
      const btn = document.querySelector(sel)
      return btn instanceof HTMLButtonElement && !btn.disabled
    },
    PLAN_START_IN_PANEL,
    { timeout },
  )
}

async function openCreatePreviewPage(page) {
  const root = foregroundStudio(page)
  await openMakeTab(root)
  const previewTab = root
    .locator('[data-testid="create-open-preview"]')
    .filter({ visible: true })
    .first()
  if (!(await previewTab.isVisible().catch(() => false))) return false
  await previewTab.waitFor({ state: 'visible', timeout: 15_000 })
  // Disabled until occupancy is preview; caller should wait for enabled.
  if (await previewTab.isDisabled().catch(() => false)) return false
  const modalSel =
    '[data-testid="sepzok-companion-page-modal"][data-page-id="light-app-preview"]'
  if (await root.locator(modalSel).isVisible().catch(() => false)) return true
  await previewTab.click()
  try {
    await root.locator(modalSel).waitFor({ state: 'visible', timeout: 20_000 })
    return true
  } catch {
    return false
  }
}

function planStartLabelIsRunning(label) {
  return /制作中|正在做|已开始|starting|making/i.test(String(label || ''))
}

async function confirmCreatePlanStart(page, t, opts = {}) {
  if (!opts.skipExpensePlanAssert) {
    await assertExpenseTaskPlanFile(page)
  }
  const root = foregroundStudio(page)
  const opener = root.locator('[data-testid="create-foot-confirm-open"]')
  const pinnedStart = root
    .locator('[data-testid="create-foot-confirm"] [data-testid="create-plan-confirm"]')
    .filter({ visible: true })
  if (
    (await pinnedStart.count()) > 0 &&
    !(await opener.isVisible().catch(() => false))
  ) {
    if (opts.revealOnly) return pinnedStart.first()
    const label = await pinnedStart.first().innerText()
    if (planStartLabelIsRunning(label)) return
    await pinnedStart.first().click()
    return
  }
  if (!(await opener.isVisible().catch(() => false))) {
    // Fork autoSubmit may already have confirmed/executed. Opening the plan
    // peer page would unmount CreateWorkStage; skip if already past confirm.
    const pastConfirm = await page.evaluate(() => {
      const files = window.__sepzokHostProbe?.studioPlanFiles?.() || {}
      const task = String(files['plans/1.md'] || '')
      const joined = Object.values(files).join('\n')
      if (joined.includes('pocket.expense.v1') || /voxel/i.test(joined)) {
        return true
      }
      const html = String(files['index.html'] || '')
      const stillStarter =
        !html || html.includes('data-pocket-empty-starter')
      if (stillStarter) return false
      return (
        /executeRequestedAt:\s*\d+/.test(task) ||
        /confirmedAt:\s*\d+/.test(task)
      )
    })
    if (pastConfirm) {
      if (opts.revealOnly) return null
      return
    }
    await openMakeTab(root)
    const openPlan = root.locator('[data-testid="create-open-plan"]')
    if (await openPlan.isVisible().catch(() => false)) {
      await openCreatePlanDrawer(page)
    }
    try {
      await opener.waitFor({ state: 'visible', timeout: 20_000 })
    } catch (err) {
      throw new Error(
        `create-expense: plan confirm opener missing after opening plan\n${err instanceof Error ? err.message : err}`,
      )
    }
  }
  if (opts.revealOnly) {
    await opener.waitFor({ state: 'visible', timeout: 10_000 })
    return opener
  }
  const filesAlreadyMaking = await page.evaluate(() => {
    const files = window.__sepzokHostProbe?.studioPlanFiles?.() || {}
    const joined = Object.values(files).join('\n')
    if (joined.includes('pocket.expense.v1') || /voxel/i.test(joined)) return true
    const html = String(files['index.html'] || '')
    const stillStarter =
      !html || html.includes('data-pocket-empty-starter')
    if (stillStarter) return false
    const el = document.querySelector(
      '.studio-session-host[data-park-mode="foreground"] [data-testid="create-work-sheet"]',
    )
    return el?.getAttribute('data-create-executing') === '1'
  })
  if (filesAlreadyMaking) return
  await ensureCreateFootConfirmOpen(page)
  const accept = createFootConfirmAction(page, 'create-plan-auto-make-accept')
  const btn = createFootConfirmAction(page, 'create-plan-confirm')
  if (await accept.isVisible().catch(() => false)) {
    const want = t('studio.createPlan.autoMakeAccept')
    const label = (await accept.innerText()).trim().replace(/\s+/g, ' ')
    if (label !== want) {
      throw new Error(`create-expense: auto-make accept is "${label}", want "${want}"`)
    }
    // Do not remember — later flows in the same browser still need the ask.
    const remember = createFootConfirmAction(
      page,
      'create-plan-auto-make-ask',
    ).locator('input[type="checkbox"]')
    if (await remember.isChecked().catch(() => false)) {
      await remember.click()
    }
    if (!(await accept.isEnabled())) {
      await waitCreatePlanConfirmReady(page)
    }
    if (!(await accept.isEnabled())) {
      throw new Error('create-expense: auto-make accept stayed disabled')
    }
    await accept.click()
    return
  }
  const start = t('studio.createPlan.start')
  const label = (await btn.innerText()).trim().replace(/\s+/g, ' ')
  const countingDown = /秒后开始|to start/i.test(label)
  if (label !== start && !countingDown) {
    throw new Error(`create-expense: start is "${label}", want "${start}"`)
  }
  if (await btn.isEnabled()) {
    await btn.click()
    return
  }
  await waitCreatePlanConfirmReady(page)
  if (!(await btn.isEnabled())) {
    throw new Error('create-expense: plan start stayed disabled')
  }
  await btn.click()
}

async function openCreatePlanEditor(page, t) {
  await closeCreatePreview(page, t('studio.createIm.preview'))
  await closeCreateChatCover(page)
  const pin = await waitCreatePlanPin(page)
  const panel = pin.locator('[data-testid="create-plan-panel"]')
  await panel.waitFor({ state: 'visible', timeout: 10_000 })
  const goal = pin.locator('.studio-create-plan-goal-title, .studio-create-plan-list')
  await goal.first().waitFor({ state: 'visible', timeout: 10_000 })
}

async function assertCreateComposerInsideSheet(page) {
  const root = foregroundStudio(page)
  const reveal = root.locator('[data-testid="create-composer-reveal"]')
  if (await reveal.isVisible().catch(() => false)) {
    await reveal.click()
  }
  const box = root.locator('.voice-first-composer-box').first()
  const attached = await box
    .waitFor({ state: 'attached', timeout: 10_000 })
    .then(() => true)
    .catch(() => false)
  if (!attached) {
    const pageId = await root
      .locator('[data-create-page]')
      .first()
      .getAttribute('data-create-page')
      .catch(() => '')
    if (pageId === 'plan' || pageId === 'preview') return
    throw new Error('create-expense: composer box missing')
  }
  const info = await box.evaluate((vbox) => {
    const studio = vbox.closest('.studio')
    const trail = vbox.querySelector('.voice-first-composer-trail')
    const btns = trail ? [...trail.querySelectorAll('button')] : []
    if (!studio || !btns.length) {
      return { ok: false, reason: 'missing composer trail' }
    }
    const sheet = studio.getBoundingClientRect()
    const box = vbox.getBoundingClientRect()
    const slop = 1
    if (box.right > sheet.right + slop || box.left < sheet.left - slop) {
      return {
        ok: false,
        reason: `vbox right ${box.right.toFixed(1)} vs studio ${sheet.right.toFixed(1)}`,
      }
    }
    for (const btn of btns) {
      const r = btn.getBoundingClientRect()
      const name = (btn.getAttribute('aria-label') || btn.textContent || '').trim()
      if (r.right > sheet.right + slop || r.width < 8) {
        return {
          ok: false,
          reason: `trail ${name} right ${r.right.toFixed(1)} vs studio ${sheet.right.toFixed(1)}`,
        }
      }
    }
    return { ok: true, reason: '' }
  })
  if (!info.ok) {
    throw new Error(`create-expense: composer overflows (${info.reason})`)
  }
}

async function assertComposerSurvivesWideFootChips(page) {
  const root = foregroundStudio(page)
  await root.evaluate((host) => {
    const foot = host.querySelector('.studio-create-sheet-foot')
    const composer = foot?.querySelector('.studio-composer')
    if (!foot || !composer) return
    if (foot.querySelector('[data-testid="overflow-probe-chips"]')) return
    const bar = document.createElement('div')
    bar.className = 'host-action-bar studio-create-im-commands'
    bar.setAttribute('data-testid', 'overflow-probe-chips')
    bar.innerHTML =
      '<button type="button" class="btn">添加到主屏幕</button><button type="button" class="btn">安装为独立应用</button><button type="button" class="btn">以后再说</button>'
    foot.insertBefore(bar, composer)
  })
  try {
    await assertCreateComposerInsideSheet(page)
  } finally {
    await root.evaluate((host) => {
      host.querySelector('[data-testid="overflow-probe-chips"]')?.remove()
    })
  }
}

async function assertPlanFloorGeometry(page, width) {
  const root = foregroundStudio(page)
  await assertNoCreateSurfaceTabs(page, 'plan companion modal')
  await openCreatePlanDrawer(page)
  const modal = page.locator(
    '[data-testid="sepzok-companion-page-modal"][data-page-id="light-app-plan"]',
  )
  const planPage = root.locator('[data-testid="create-plan-page"]')
  const planPin = root.locator('[data-testid="create-plan-pin"]')
  const floor = (await modal.isVisible().catch(() => false))
    ? modal
    : (await planPage.isVisible().catch(() => false))
      ? planPage
      : planPin
  await floor.waitFor({ state: 'visible', timeout: 10_000 })
  if (!(await modal.isVisible().catch(() => false))) {
    throw new Error(
      'create-expense: plan should open in companion modal (sepzok-companion-page-modal)',
    )
  }
  const pin = floor.locator('[data-testid="create-plan-pin"]').or(planPin)
  await pin.first().waitFor({ state: 'visible', timeout: 20_000 })
  const panel = page.locator(
    '[data-testid="sepzok-companion-page-modal"] [data-testid="create-plan-panel"]',
  )
  await panel.first().waitFor({ state: 'visible', timeout: 10_000 })
  const inPhone = await page
    .locator('.preview-device [data-testid="create-plan-panel"]')
    .count()
  if (inPhone) {
    throw new Error('create-expense: plan panel is still inside the phone frame')
  }
  const sheet = root.locator(
    '[data-testid="create-work-sheet"][data-base-chat-page="1"]',
  )
  if (!(await sheet.isVisible().catch(() => false))) {
    throw new Error('create-expense: base chat sheet should stay under the plan modal')
  }
  const foot = root.locator('.studio-create-sheet-foot')
  if (!(await foot.isVisible().catch(() => false))) {
    throw new Error(
      'create-expense: create foot should stay available with the plan modal open',
    )
  }
  const floorBox = await floor.boundingBox()
  if (!floorBox) {
    throw new Error('create-expense: missing plan modal geometry')
  }
  if (floorBox.width < width * 0.5) {
    throw new Error(
      `create-expense: plan modal should be wide enough (${floorBox.width} of ${width})`,
    )
  }
  const cancel = root.locator(
    '[data-testid="create-plan-foot-actions"] [data-testid="create-plan-cancel"]',
  )
  if (await cancel.count()) {
    throw new Error('create-expense: plan page still has a revert control')
  }
  const confirmInPin = await pin.locator('[data-testid="create-plan-confirm"]').count()
  if (confirmInPin) {
    throw new Error('create-expense: plan confirm is still inside the document')
  }
}

async function assertCreatePagerWraps(page) {
  await assertNoCreateSurfaceTabs(page, 'pager wrap')
}

async function assertLookPreviewCanOpenPlan(page, t) {
  const root = foregroundStudio(page)
  if (await root.locator('[data-testid="create-look-primary"]').count()) {
    throw new Error('create-expense: header preview should not appear once the plan is the floor')
  }
  const chevron = root.locator('[data-testid="create-look-chevron"]')
  if (await chevron.count()) {
    throw new Error('create-expense: plan chevron should not appear')
  }
  await openCreatePlanDrawer(page)
  await assertPlanFloorGeometry(page, page.viewportSize()?.width || 390)
  await openCreateLookPreview(page, t)
  if (page.__androidSurface) {
    // Native isolate: host iframe has no contentDocument. Prefer live /live/
    // h1; if the overlay is not mounted yet, the file contract is the title.
    let title = ''
    let preview = await connectAndroidLivePreview(page)
    if (!preview) {
      await page.evaluate(() => {
        const slot = document.querySelector('.preview-native-slot')
        const r = slot?.getBoundingClientRect()
        const token = window.__sepzokHostBridgeToken
        const meta = window.__sepzokHostProbe?.studioAppMeta?.()
        const android = window.SepzokAndroid
        if (
          !slot ||
          !r ||
          r.width < 2 ||
          !meta?.id ||
          !token ||
          !android?.studioAgentRpc
        ) {
          return false
        }
        android.studioAgentRpc(
          token,
          'previewShow',
          JSON.stringify({
            appId: meta.id,
            entry: 'index.html',
            left: r.left,
            top: r.top,
            width: r.width,
            height: r.height,
            cssWidth: 390,
            cssHeight: 844,
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight,
            bezel: true,
          }),
        )
        return true
      })
      await new Promise((r) => setTimeout(r, 500))
      preview = await connectAndroidLivePreview(page)
    }
    if (preview) {
      try {
        title = String(
          (await evalNativeLiveEntry(
            preview,
            `(document.querySelector('h1')?.innerText || '').trim()`,
          )) || '',
        ).trim()
      } finally {
        preview.close()
      }
    }
    if (/花销|记/.test(title)) return
    const html = await page.evaluate(
      () =>
        String(
          window.__sepzokHostProbe?.studioPlanFiles?.()?.['index.html'] || '',
        ),
    )
    if (/花销|记/.test(html) && /<h1[\s>]/i.test(html)) return
    throw new Error(
      `create-expense: preview title is "${title}", want 记花销 (html has title=${/花销|记/.test(html)})`,
    )
  }
  const title = (await previewFrame(page).locator('h1').innerText()).trim()
  if (!/花销|记/.test(title)) {
    throw new Error(`create-expense: preview title is "${title}", want 记花销`)
  }
}

/**
 * @param {import('playwright').Page} page
 */
function visibleCreateTranscript(page) {
  const inStudio = foregroundStudio(page).locator(TRANSCRIPT_SEL)
  return inStudio
}

async function transcriptBodies(page) {
  return visibleCreateTranscript(page).locator('.bubble .bubble-body').allInnerTexts()
}

/**
 * @param {import('playwright').Page} page
 * @param {string} needle
 * @param {string} label
 */
async function assertTranscriptHas(page, needle, label) {
  const texts = (await transcriptBodies(page)).join('\n')
  if (!texts.includes(needle)) {
    throw new Error(`create-expense: transcript missing ${label} (${needle})\n${texts}`)
  }
}

/**
 * @param {import('playwright').Page} page
 * @param {string} needle
 * @param {string} label
 */
function visibleAskButtons(page, name) {
  return foregroundStudio(page)
    .getByRole('button', { name, exact: true })
    .filter({ visible: true })
}

async function dumpCreateTrialHint(page) {
  return page.evaluate(() => {
    const fg =
      document.querySelector(
        '.studio-session-host[data-park-mode="foreground"]',
      ) || document.querySelector('.studio-session-host') || document.body
    const host = fg?.querySelector('.studio-preview-host')
    const pane = fg?.querySelector('[data-testid="create-preview-pane"]')
    const rect = (el) => {
      if (!(el instanceof HTMLElement)) return null
      const box = el.getBoundingClientRect()
      const css = window.getComputedStyle(el)
      return {
        className: el.className,
        text: (el.textContent || '').slice(0, 80),
        hidden: el.hidden,
        display: css.display,
        visibility: css.visibility,
        opacity: css.opacity,
        w: Math.round(box.width),
        h: Math.round(box.height),
        y: Math.round(box.y),
        inPane: Boolean(el.closest('.studio-create-preview-pane')),
        inHiddenHost: Boolean(el.closest('.studio-preview-host')),
      }
    }
    return JSON.stringify(
      {
        paneHidden: pane instanceof HTMLElement ? pane.hidden : null,
        hostDisplay: host ? window.getComputedStyle(host).display : null,
        hints: [...document.querySelectorAll('.preview-trial-hint')].map(rect),
        floats: [...document.querySelectorAll('.preview-float')].map((el) => ({
          ...rect(el),
          trialShown: el instanceof HTMLElement ? el.dataset.trialShown || null : null,
        })),
        emptyStarter: Boolean(
          fg?.querySelector('[data-pocket-empty-starter]'),
        ),
      },
      null,
      2,
    )
  })
}

/**
 * After start making, preview already has a usable first version.
 * @param {import('playwright').Page} page
 * @param {(key: string) => string} t
 */
async function waitUsableExpensePreview(page, t, opts = {}) {
  const skipStageAssert = opts.skipStageAssert === true
  const stop = t('studio.menu.stop')
  const trialHint = t('studio.preview.trialHint')
  const hint = page
    .locator('.preview-trial-hint.is-stage-below')
    .filter({ hasText: trialHint })
    .first()
  const hintSeen = hint
    .waitFor({ state: 'visible', timeout: 90_000 })
    .then(() => true)
    .catch(() => false)
  try {
    await assertNoEmptyAppWriteGate(page)
    const previewTimeout = page.__androidSurface ? 180_000 : 90_000
    const ready = await waitFnValue(
      page,
      (stopLabel) => {
        const failures = window.__sepzokHostProbe?.studioToolFailures?.() || []
        if (
          failures.some((row) =>
            /Empty app: write plans\/1\.md|空应用先写 plans\/1\.md/.test(
              String((row && row.error) || ''),
            ),
          )
        ) {
          return 'empty-app-gate'
        }
        const files = window.__sepzokHostProbe?.studioPlanFiles?.() || {}
        const joined = Object.values(files).join('\n')
        // File / iframe content wins over sticky aria-busy (android/own-first).
        // Empty starter chrome alone is not a usable first version.
        if (
          joined.includes('pocket.expense.v1') &&
          !String(files['index.html'] || '').includes('data-pocket-empty-starter')
        ) {
          return 'preview-ready'
        }
        const frames = [...document.querySelectorAll('iframe.preview-frame')]
        const preview = frames.some((iframe) => {
          const srcdoc =
            iframe && 'srcdoc' in iframe ? String(iframe.srcdoc || '') : ''
          let inner = ''
          try {
            inner = iframe.contentDocument?.documentElement?.outerHTML || ''
          } catch {
            inner = ''
          }
          return (
            srcdoc.includes('pocket.expense.v1') ||
            inner.includes('pocket.expense.v1')
          )
        })
        if (preview) return 'preview-ready'
        const transcript = document.querySelector('.studio-im-transcript')
        if (transcript?.getAttribute('aria-busy') === 'true') return false
        const sending = [...document.querySelectorAll('.studio-composer-send')].some(
          (el) => (el.textContent || '').trim() === stopLabel,
        )
        if (sending) return false
        return false
      },
      stop,
      { timeout: previewTimeout },
    )
    if (ready === 'empty-app-gate') {
      await assertNoEmptyAppWriteGate(page)
    }
  } catch (err) {
    await assertNoEmptyAppWriteGate(page)
    const snippet = await page.evaluate(() => {
      const probe = window.__sepzokHostProbe
      const files = probe?.studioPlanFiles?.() || {}
      const fg = document.querySelector(
        '.studio-session-host[data-park-mode="foreground"]',
      )
      const iframe = fg?.querySelector('iframe.preview-frame')
      const srcdoc =
        iframe && 'srcdoc' in iframe ? String(iframe.srcdoc || '') : ''
      return JSON.stringify(
        {
          replay: probe?.createReplayActive?.() === true,
          planPaths: Object.keys(files),
          htmlHead: String(files['index.html'] || '').slice(0, 180),
          emptyStarter: String(files['index.html'] || '').includes(
            'data-pocket-empty-starter',
          ),
          titledExpense: String(files['index.html'] || '').includes('记花销'),
          executeRequested: /executeRequestedAt:\s*\d+/.test(
            String(files['plans/1.md'] || ''),
          ),
          confirmedAt: /confirmedAt:\s*\d+/.test(String(files['plans/1.md'] || '')),
          jsHasExpense: String(files['index.html'] || '').includes('pocket.expense')
            ? true
            : String(
                Object.values(files).join('\n'),
              ).includes('pocket.expense.v1'),
          failures: (probe?.studioToolFailures?.() || []).slice(0, 8),
          srcdoc: srcdoc.slice(0, 280),
          busy:
            fg
              ?.querySelector('.studio-im-transcript')
              ?.getAttribute('aria-busy') || null,
        },
        null,
        2,
      )
    })
    throw new Error(
      `create replay: first version missing pocket.expense.v1\n${snippet}\n${err}`,
    )
  }
  // React occupancy (runEnabled) can lag disk writes. Wait until 预览 is enabled.
  await page.waitForFunction(
    () => {
      const host =
        document.querySelector(
          '.studio-session-host[data-park-mode="foreground"]',
        ) || document
      const btn = [
        ...host.querySelectorAll('[data-testid="create-open-preview"]'),
      ].find(
        (el) =>
          el instanceof HTMLButtonElement &&
          el.getClientRects().length > 0 &&
          !el.disabled,
      )
      return Boolean(btn)
    },
    null,
    { timeout: 90_000 },
  )
  await openCreateLookPreview(page, t)
  await page.waitForFunction(
    () => {
      const host =
        document.querySelector(
          '.studio-session-host[data-park-mode="foreground"]',
        ) || document
      const modal = host.querySelector(
        '[data-testid="sepzok-companion-page-modal"][data-page-id="light-app-preview"]',
      )
      if (!modal) return false
      const work = modal.querySelector('[data-testid="create-preview-pane"]')
      return work instanceof HTMLElement && !work.hidden
    },
    null,
    { timeout: 90_000 },
  )
  if (!skipStageAssert) {
    const shown = page.locator(
      '.studio-create-preview-pane .preview-float.is-create-stage[data-trial-shown="1"]',
    )
    const seen =
      (await hintSeen) ||
      (await hint
        .waitFor({ state: 'visible', timeout: 8_000 })
        .then(() => true)
        .catch(() => false)) ||
      (await shown
        .waitFor({ state: 'attached', timeout: 8_000 })
        .then(() => true)
        .catch(() => false))
    if (!seen) {
      const dump = await dumpCreateTrialHint(page)
      throw new Error(
        `create-expense: missing trial hint "${trialHint}"\n${dump}`,
      )
    }
    if (await hint.isVisible().catch(() => false)) {
      await assertCreatePreviewTrialHint(page, t)
    }
  }
  await page.waitForFunction(
    () => {
      const files = window.__sepzokHostProbe?.studioPlanFiles?.() || {}
      const html = String(files['index.html'] || '')
      if (html.includes('id="sum"') || html.includes("id='sum'")) return true
      const frame = document.querySelector(
        '.studio-session-host[data-park-mode="foreground"] iframe.preview-frame',
      )
      if (frame && 'srcdoc' in frame && String(frame.srcdoc || '').includes('id="sum"')) {
        return true
      }
      const doc = frame && 'contentDocument' in frame ? frame.contentDocument : null
      return Boolean(doc?.querySelector('#sum'))
    },
    null,
    { timeout: page.__androidSurface ? 60_000 : 90_000 },
  )
  // Android WebView often cannot read iframe contentDocument; file / srcdoc
  // already proved #sum. Prefer live frame when reachable.
  const sumLive = await previewFrame(page)
    .locator('#sum')
    .waitFor({ state: 'visible', timeout: 8_000 })
    .then(() => true)
    .catch(() => false)
  if (sumLive) {
    await previewFrame(page).locator('h1').waitFor({
      state: 'visible',
      timeout: 8_000,
    })
  } else if (!page.__androidSurface) {
    await previewFrame(page).locator('h1').waitFor({
      state: 'visible',
      timeout: 15_000,
    })
    await previewFrame(page).locator('#sum').waitFor({
      state: 'visible',
      timeout: 15_000,
    })
  }
  if (!skipStageAssert) {
    await dismissStoppedRoundLatch(page, t)
    await assertCreatePreviewStage(page, t, {
      skipIterateExercise: opts.skipIterateExercise === true,
    })
    await assertCreateSheetHeadOpaque(page)
    await assertCreateSheetNameIcon(page)
  }
}

/**
 * Incomplete-round Continue / Not now shares the «Not now» label with
 * firstSuccessPin.later. Dismiss the latch when preview files are already usable.
 * @param {import('playwright').Page} page
 * @param {(key: string) => string} t
 */
async function dismissStoppedRoundLatch(page, t) {
  const cont = t('studio.continue.action')
  const dismiss = t('studio.continue.dismiss')
  const foot = foregroundStudio(page).locator('.studio-create-sheet-foot')
  const contBtn = foot
    .getByRole('button', { name: cont, exact: true })
    .filter({ visible: true })
  const dismissBtn = foot
    .getByRole('button', { name: dismiss, exact: true })
    .filter({ visible: true })
  if (!(await contBtn.count()) || !(await dismissBtn.count())) return
  await dismissBtn.first().click()
  await page.waitForTimeout(500)
}

async function assertCreatePreviewTrialHint(page, t) {
  const trialHint = t('studio.preview.trialHint')
  const hint = page
    .locator(
      '.studio-create-preview-pane .preview-float-host.is-create-stage > .preview-trial-hint.is-stage-below',
    )
    .filter({ hasText: trialHint })
    .first()
  try {
    await hint.waitFor({ state: 'visible', timeout: 8_000 })
  } catch {
    const dump = await dumpCreateTrialHint(page)
    throw new Error(`create-expense: missing trial hint "${trialHint}"\n${dump}`)
  }
  const insideWrap = await page
    .locator(
      '.studio-create-preview-pane .preview-float-scene-wrap > .preview-trial-hint',
    )
    .count()
  if (insideWrap > 0) {
    throw new Error(
      'create-expense: trial hint must stay outside scene-wrap so the glass keeps pointer events',
    )
  }
}

async function assertCreateFootButtonRow(page) {
  const report = await page.evaluate(() => {
    const host =
      document.querySelector(
        '.studio-session-host[data-park-mode="foreground"]',
      ) || document
    const actions = host.querySelector('.studio-create-sheet-actions')
    const composer = host.querySelector('.studio-composer')
    if (!actions) return { error: 'missing command row' }
    const buttons = [...actions.querySelectorAll('.btn, [data-testid^="create-open-"]')].filter((el) => {
      if (el.closest('.studio-create-im-cascade')) return false
      // Floating confirm panel sits above the row; do not treat its buttons
      // as a second chrome row.
      if (el.closest('[data-testid="create-foot-confirm-panel"]')) return false
      // First-success / preview tips sit above the command row.
      if (el.closest('.studio-tip, .preview-trial-hint, [data-testid*="tip"]')) {
        return false
      }
      const text = (el.innerText || '').replace(/\s+/g, ' ').trim()
      if (text === '知道了' || text === 'Got it') return false
      const r = el.getBoundingClientRect()
      return r.width > 1 && r.height > 1
    })
    if (!buttons.length) return { error: 'command row has no buttons' }
    const rects = buttons.map((el) => el.getBoundingClientRect())
    const widths = rects.map((r) => r.width)
    const min = Math.min(...widths)
    const max = Math.max(...widths)
    const rowTops = new Set(rects.map((r) => Math.round(r.top / 6)))
    const composerBox = composer?.getBoundingClientRect()
    const composerOpen = Boolean(composerBox && composerBox.height > 1)
    const belowComposer = Boolean(
      composerOpen &&
        composerBox &&
        rects.some((r) => r.bottom > composerBox.top + 4),
    )
    const detail = buttons.map((el) => ({
      tid: el.getAttribute('data-testid'),
      text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 24),
      top: Math.round(el.getBoundingClientRect().top),
      w: Math.round(el.getBoundingClientRect().width),
    }))
    return {
      min,
      max,
      rowCount: rowTops.size,
      belowComposer,
      count: rects.length,
      detail,
    }
  })
  if (report.error) throw new Error(`create-expense: ${report.error}`)
  if (report.belowComposer) {
    throw new Error('create-expense: command buttons must sit above the composer')
  }
  if (report.rowCount > 1) {
    throw new Error(
      `create-expense: command buttons split into ${report.rowCount} rows ${JSON.stringify(report.detail)}`,
    )
  }
  if (report.max > report.min * 1.2) {
    throw new Error(
      `create-expense: command buttons are unequal (${Math.round(report.min)} vs ${Math.round(report.max)})`,
    )
  }
}

async function assertCreatePreviewStage(page, t, opts = {}) {
  await assertNoCreateSurfaceTabs(page, 'preview stage')
  const root = foregroundStudio(page)
  const pane = root.locator('[data-testid="create-preview-pane"]')
  await pane.waitFor({ state: 'visible', timeout: 15_000 })
  const occupancy = await root
    .locator('[data-testid="create-work-stage"]')
    .getAttribute('data-occupancy')
  if (occupancy !== 'preview') {
    throw new Error(`create-expense: work stage occupancy is "${occupancy}", want preview`)
  }
  if (await page.locator('[data-testid="create-preview-commands"]').count()) {
    throw new Error('create-expense: work stage still stacks preview-tab commands on the foot')
  }
  if (await page.locator('[data-testid="create-preview-open-app"]').count()) {
    throw new Error('create-expense: foot 去使用 duplicates bottom 运行')
  }
  if (await page.locator('[data-testid="create-preview-collapse"]').count()) {
    throw new Error('create-expense: collapse should not appear on the work stage')
  }
  await openMakeTab(root)
  const runKey = page.locator('[data-testid="create-open-run"]').first()
  if (!(await runKey.isVisible().catch(() => false))) {
    throw new Error('create-expense: bottom 运行 should stay on the work stage')
  }
  const foot = root.locator('.studio-create-sheet-foot')
  const packLabel = t('studio.tip.firstSuccessPin.pack')
  const packOnFoot = await foot
    .getByRole('button', { name: packLabel, exact: true })
    .filter({ visible: true })
    .count()
  if (packOnFoot) {
    throw new Error(`create-expense: ${packLabel} is on the create foot`)
  }
  for (const key of ['studio.menu.packApk']) {
    const label = t(key)
    const count = await foot
      .getByRole('button', { name: label, exact: true })
      .filter({ visible: true })
      .count()
    if (count) {
      throw new Error(`create-expense: ${label} is on the create foot`)
    }
  }
  // firstSuccessPin.later shares «Not now» with continue.dismiss — only flag
  // when the pin pack control is also present (handled above).
  const railCount = await page.locator('.preview-float-rail-btn').count()
  if (railCount > 0) {
    const railVisible = await page.locator('.preview-float-rail-btn').first().isVisible()
    if (railVisible) {
      throw new Error('create-expense: create work stage still shows a side rail')
    }
  }
  const wrap = page.locator('.studio-create-preview-pane .preview-float-scene-wrap').first()
  await wrap.waitFor({ state: 'visible', timeout: 15_000 })
  const bezel = await wrap.evaluate((el) => el.classList.contains('is-bezel-host'))
  if (!bezel) {
    throw new Error('create-expense: work stage should draw a phone bezel')
  }
  const sceneFit = await page
    .locator('.studio-create-preview-pane .preview-float-scene')
    .first()
    .evaluate((el) => {
      const style = getComputedStyle(el)
      return { zoom: style.zoom, transform: style.transform }
    })
  const zoomN = Number.parseFloat(String(sceneFit.zoom))
  if (!Number.isFinite(zoomN) || zoomN <= 0) {
    throw new Error(`create-expense: live preview zoom missing (${JSON.stringify(sceneFit)})`)
  }
  if (sceneFit.transform && sceneFit.transform !== 'none') {
    throw new Error(
      `create-expense: live preview still transform-scales (${JSON.stringify(sceneFit)})`,
    )
  }
  await assertCreateTabStepLayout(root)
  if (!opts.skipIterateExercise) {
    const confirmOpen = root.locator('[data-testid="create-foot-confirm-open"]')
    if (await confirmOpen.isVisible().catch(() => false)) {
      await assertCreateFootButtonRow(page)
      await finishIterateScope(page, t)
    }
  }
  const stage = page.locator('.preview-float.is-create-stage .preview-float-stage').first()
  await stage.waitFor({ state: 'visible', timeout: 15_000 })
}

async function finishIterateScope(page, t) {
  const root = foregroundStudio(page)
  const confirm = root
    .locator('.studio-create-im-commands')
    .getByRole('button', { name: t('studio.createIm.iterateConfirm') })
  // iterate-scope may already have opened the scope panel.
  if (!(await confirm.isVisible().catch(() => false))) {
    const panel = await ensureCreateFootConfirmOpen(page)
    const reveal = panel.locator('[data-testid="create-composer-reveal"]')
    if (await reveal.isVisible().catch(() => false)) {
      await reveal.click()
    }
    const panel2 = await ensureCreateFootConfirmOpen(page)
    const addCap = panel2.locator('[data-testid="create-foot-idea-scope"]')
    try {
      await addCap.waitFor({ state: 'visible', timeout: 8_000 })
    } catch {
      throw new Error('create-expense: iterate panel missing 增加能力')
    }
    await addCap.click()
    try {
      await confirm.waitFor({ state: 'visible', timeout: 8_000 })
    } catch {
      throw new Error('create-expense: 增加能力 has no confirm button')
    }
  }
  await openMakeStep(root, 'preview')
}

/**
 * Visible button labels in one command row. Used so creation stills
 * fail when two shots show the same list.
 * @param {import('playwright').Locator} root
 * @param {string} selector
 */
async function visibleButtonLabels(root, selector) {
  return root.locator(selector).evaluateAll((nodes) =>
    nodes
      .filter((el) => el.getClientRects().length > 0)
      .map((el) =>
        (el.innerText || el.getAttribute('aria-label') || '')
          .replace(/\s+/g, ' ')
          .trim(),
      )
      .filter(Boolean),
  )
}

/**
 * @param {import('playwright').Page} page
 * @param {string} id
 * @param {string[]} labels
 */
function rememberDistinctButtonList(page, id, labels) {
  if (!labels.length) {
    throw new Error(`create-expense: ${id} button list is empty`)
  }
  const sig = labels.join('|')
  const prev = page.__createExpenseButtonLists || []
  if (prev.some((row) => row.sig === sig)) {
    const prior = prev.find((row) => row.sig === sig)
    throw new Error(
      `create-expense: ${id} repeats the ${prior.id} button list (${sig})`,
    )
  }
  page.__createExpenseButtonLists = [...prev, { id, sig }]
  return sig
}

async function assertCreateSheetHeadOpaque(page) {
  const head = foregroundStudio(page).locator('.studio-create-sheet-head').first()
  await head.waitFor({ state: 'visible', timeout: 15_000 })
  const bg = await head.evaluate((el) => getComputedStyle(el).backgroundColor)
  if (!bg || bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)') {
    throw new Error(`create-expense: create sheet head background is ${bg}`)
  }
}

async function assertCreateSheetNameIcon(page) {
  const icon = foregroundStudio(page).locator('.studio-create-sheet-name-icon').first()
  await icon.waitFor({ state: 'visible', timeout: 15_000 })
}

async function assertUserTurn(page, needle, label) {
  await revealCreateTranscript(page)
  const needles = Array.isArray(needle) ? needle : [needle]
  const texts = await visibleCreateTranscript(page)
    .locator('.bubble-user .bubble-body')
    .allInnerTexts()
  if (!needles.some((n) => texts.some((row) => row.includes(n)))) {
    const all = await visibleCreateTranscript(page)
      .locator('.bubble')
      .evaluateAll((nodes) =>
        nodes.map((node) => ({
          className: node.className,
          text: (node.querySelector('.bubble-body')?.textContent || '').slice(0, 120),
        })),
      )
    throw new Error(
      `create-expense: user turn missing ${label} (${needles.join(' / ')})\n${texts.join('\n')}\n${JSON.stringify(all, null, 2)}`,
    )
  }
}

/**
 * Confirm-class turns for this replay. Preview fill (12 / 咖啡) must stay out.
 * @param {import('playwright').Page} page
 * @param {(key: string) => string} t
 */
async function assertCreateTranscript(page, t) {
  await revealCreateTranscript(page, t('studio.createIm.preview'))
  await assertUserTurn(page, BRIEF_PROMPT, 'send brief')
  const texts = (await transcriptBodies(page)).join('\n')
  if (texts.includes('12') || texts.includes('咖啡')) {
    throw new Error(`create-expense: preview fill leaked into transcript\n${texts}`)
  }
  if (/先看看这一版版面/.test(texts)) {
    throw new Error(`create-expense: transcript still has layout ask\n${texts}`)
  }
}

/**
 * Leave Studio and open the same session again so we know putApp kept the turns.
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 * @param {(key: string) => string} t
 */
async function leaveToHomeDock(page, locale, t) {
  // Desktop: project dock seat; mobile: home chat dock.
  const dock = page
    .locator(
      '[data-guide-target="dock-project"], [data-testid="home-chat-dock"]',
    )
    .filter({ visible: true })
  for (let i = 0; i < 8; i += 1) {
    const onDock = (await dock.count()) > 0
    const sheetOpen = await page
      .locator('.studio-create-sheet')
      .filter({ visible: true })
      .count()
    if (onDock && !sheetOpen) break
    await page.evaluate(() => {
      const back = document.querySelector(
        '.page-back, .runner-host-exit-btn',
      )
      if (back instanceof HTMLElement) back.click()
      const a = window.__sepzokHostProbe
      const b = window.__zaogetHostProbe
      const goHome = a?.goHome || b?.goHome
      if (typeof goHome === 'function') {
        goHome()
        return
      }
      const go = window['__sepzokGoHome']
      if (typeof go === 'function') go()
    })
    const studioBack = byName(page, t('studio.nav.back'))
    if (await studioBack.count()) {
      const clicked = await page.evaluate((label) => {
        const btn = [...document.querySelectorAll('button')].find(
          (el) =>
            (el.innerText || el.textContent || '').trim() === label &&
            el.getClientRects().length > 0,
        )
        if (!(btn instanceof HTMLElement)) return 'missing'
        try {
          btn.click()
          return 'ok'
        } catch (err) {
          return err instanceof Error ? err.stack || err.message : String(err)
        }
      }, t('studio.nav.back'))
      if (clicked !== 'ok' && clicked !== 'missing') {
        throw new Error(`create-expense: studio back click failed\n${clicked}`)
      }
    }
    await page.waitForTimeout(250)
  }
  await dock.first().waitFor({ state: 'visible', timeout: 30_000 })
  void locale
}

async function clickGuideTarget(page, target) {
  await page.locator(`[data-guide-target="${target}"]`).first().waitFor({
    state: 'attached',
    timeout: 15_000,
  })
  const clicked = await page.evaluate((id) => {
    const el = document.querySelector(`[data-guide-target="${id}"]`)
    if (!(el instanceof HTMLElement)) return false
    el.click()
    return true
  }, target)
  if (!clicked) throw new Error(`create-expense: missing dock ${target}`)
}

async function openCreateChatRow(page, t, appId) {
  // Chats list via probe (dock has no create slot).
  const opened = await page.evaluate(() => {
    const a = window.__sepzokHostProbe
    const b = window.__zaogetHostProbe
    const open = a?.openChatsSurface || b?.openChatsSurface
    if (typeof open !== 'function') return false
    const r = open()
    return Boolean(r?.ok !== false)
  })
  if (!opened) {
    throw new Error('create-expense: openChatsSurface failed')
  }
  await waitChatsSurface(page)
  if (appId) {
    const row = page.locator(
      `.library-store:not([inert]) [data-chat-row-id="${appId}"] .host-row-main`,
    )
    const ready = await row
      .first()
      .waitFor({ state: 'visible', timeout: 8_000 })
      .then(() => true)
      .catch(() => false)
    if (!ready) {
      const dump = await page.evaluate((id) => {
        const list = document.querySelector('[data-virtual-host-list]')
        const root = document.querySelector('.library-store:not([inert])')
        const ids = [
          ...(root?.querySelectorAll('[data-chat-row-id]') || []),
        ].map((el) => el.getAttribute('data-chat-row-id'))
        const titles = [
          ...(root?.querySelectorAll('.host-row-title') || []),
        ].map((el) => (el.textContent || '').trim().slice(0, 40))
        return {
          id,
          virtualCount: list?.getAttribute('data-virtual-count') || '',
          virtualStart: list?.getAttribute('data-virtual-start') || '',
          virtualEnd: list?.getAttribute('data-virtual-end') || '',
          mountedIds: ids.slice(0, 24),
          titles: titles.slice(0, 12),
          storeCount: document.querySelectorAll('.library-store').length,
        }
      }, appId)
      throw new Error(
        `create-expense: chat row missing for ${appId}\n${JSON.stringify(dump)}`,
      )
    }
    await row.first().click()
    return
  }
  const names = ['记花销', t('library.apps.defaultName'), t('chrome.inUse.draftHint')]
  const openedByName = await page.evaluate((needles) => {
    const root = document.querySelector('.library-store:not([inert])')
    const list = root?.querySelector('.host-list.library-app-list')
    if (!list) return false
    const rows = [...list.querySelectorAll('.host-row-main')]
    const hit = needles
      .map((name) =>
        rows.find((row) => (row.textContent || '').includes(name)),
      )
      .find((row) => row instanceof HTMLElement)
    if (!(hit instanceof HTMLElement)) return false
    hit.click()
    return true
  }, names)
  if (openedByName) return
  const text = (await page.locator('body').innerText()).slice(0, 2000)
  throw new Error(`create-expense: create chats missing 记花销\n${text}`)
}

async function reopenPersistedChat(page, locale, t) {
  const appId = await page.evaluate(() => {
    const host = document.querySelector(
      '.studio-session-host[data-park-mode="foreground"]',
    )
    return host?.getAttribute('data-app-id') || ''
  })
  await leaveToHomeDock(page, locale, t)
  await openCreateChatRow(page, t, appId)
  const studio = page.locator('.studio-create-sheet').filter({ visible: true }).first()
  try {
    await studio.waitFor({ state: 'visible', timeout: 20_000 })
  } catch (err) {
    const text = (await page.locator('body').innerText()).slice(0, 2000)
    throw new Error(`create-expense: create dialog did not reopen\n${text}\n${err}`)
  }
  await assertNoCreateSurfaceTabs(page, 'reopen chat')
  // Preview is companion-modal only after first version — not a sheet stage.
  try {
    await openCreateLookPreview(page, t)
  } catch (err) {
    const dump = await page.evaluate(() => {
      const fg = document.querySelector(
        '.studio-session-host[data-park-mode="foreground"]',
      )
      const probe = window.__sepzokHostProbe
      const files = probe?.studioPlanFiles?.() || {}
      const modal = fg?.querySelector(
        '[data-testid="sepzok-companion-page-modal"][data-page-id="light-app-preview"]',
      )
      return {
        fgId: fg?.getAttribute('data-app-id') || '',
        page: fg
          ?.querySelector('[data-testid="create-work-sheet"]')
          ?.getAttribute('data-create-page'),
        modalOpen: Boolean(modal),
        buttons: [...(fg?.querySelectorAll('button') || [])]
          .filter((el) => el.getClientRects().length > 0)
          .map((el) =>
            (el.innerText || el.getAttribute('aria-label') || '')
              .trim()
              .slice(0, 40),
          )
          .filter(Boolean)
          .slice(0, 24),
        paths: Object.keys(files),
        emptyStarter: String(files['index.html'] || '').includes(
          'data-pocket-empty-starter',
        ),
        jsHasExpense: String(Object.values(files).join('\n')).includes(
          'pocket.expense.v1',
        ),
        htmlHead: String(files['index.html'] || '').slice(0, 180),
      }
    })
    throw new Error(
      `create-expense: reopen did not show preview modal\n${JSON.stringify(dump, null, 2)}\n${err}`,
    )
  }
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function createExpenseFlow(locale) {
  const t = copy(locale)
  const start = t('chrome.createGuide.brief.start')

  return {
    id: `create-expense-${locale}`,
    flowId: 'create-expense',
    title: locale === 'en' ? 'Create expense e2e' : '创建：记花销',
    articleIds: ['start-first', 'make-describe', 'make-preview'],
    locale,
    auth: 'session',
    extraQuery: { 'pocket-create-replay': 'expense-v1' },
    chapterTitles: {
      start: locale === 'en' ? 'Start making' : '写出要做的事',
      describe: locale === 'en' ? 'Describe' : '怎么描述',
      preview: locale === 'en' ? 'Preview' : '预览',
    },
    stepMeta: [
      {
        stepId: 'send-brief',
        title: start,
        chapterId: 'start',
        articleId: 'start-first',
        description: BRIEF_PROMPT,
      },
      {
        stepId: 'fill-preview',
        title: locale === 'en' ? 'Fill 12 / coffee' : '预览填 12 / 咖啡',
        chapterId: 'preview',
        articleId: 'make-preview',
      },
    ],
    async prepareState(page, _session, ctx) {
      return prepareEmptyCreate(page, locale, ctx)
    },
    steps: {
      'send-brief': defineActions([
        {
          actionId: 'before',
          type: 'move',
          title: start,
          captureStill: true,
          run: async (page, session) => {
            const inspire = foregroundStudio(page).locator(
              '[data-testid="create-inspire-open"]',
            )
            await inspire.waitFor({ state: 'visible', timeout: 10_000 })
            return session.docClick(page, inspire, {
              click: false,
              label: 'idea-page',
            })
          },
        },
        {
          // Soft-copyright: typed requirements must be visible (distinct from 找灵感).
          // Unattended reuse: staging manifest captureActionIds wins — include `typed`
          // (or clear stale ids) or this still is skipped even with captureStill:true.
          actionId: 'typed',
          type: 'move',
          title: BRIEF_PROMPT,
          captureStill: true,
          run: async (page, session) => {
            await typeCreateComposer(page, BRIEF_PROMPT, locale)
            const box = foregroundStudio(page)
              .locator('.studio-create-sheet-foot textarea')
              .first()
            const value = await box.inputValue()
            if (value !== BRIEF_PROMPT) {
              throw new Error(
                `create-expense: typed still wants "${BRIEF_PROMPT}", got "${value}"`,
              )
            }
            return session.docClick(page, box, {
              click: false,
              label: '写出要求',
            })
          },
        },
        {
          actionId: 'click',
          type: 'custom',
          title: start,
          run: async (page) => {
            await clickSendUntilStartMaking(page, locale)
          },
        },
        {
          // Four keys under the last reply (companion path after brief).
          actionId: 'bubble-keys',
          type: 'move',
          title: t('studio.createPlan.stepsLabel'),
          captureStill: true,
          run: async (page, session) => {
            await dismissCompanionPageModal(page)
            const rootKeys = foregroundStudio(page)
            await openMakeTab(rootKeys)
            const keys = createPageSteps(rootKeys).filter({ visible: true }).first()
            const openPlan = rootKeys
              .locator('[data-testid="create-open-plan"]')
              .filter({ visible: true })
              .first()
            await openPlan.waitFor({ state: 'visible', timeout: 20_000 })
            const labels = await visibleButtonLabels(
              page,
              '[data-testid="create-page-steps"] button, [data-testid="create-open-idea"], [data-testid="create-open-plan"], [data-testid="create-open-preview"], [data-testid="create-open-run"]',
            )
            rememberDistinctButtonList(page, 'bubble-keys', labels)
            const target = (await keys.count()) ? keys : openPlan
            return session.docClick(page, target, {
              click: false,
              label: labels.slice(0, 4).join(' · ') || '计划',
            })
          },
        },
        {
          actionId: 'make',
          type: 'custom',
          title: t('studio.createIm.execute'),
          run: async (page) => {
            const execute = t('studio.createIm.execute')
            const spot = foregroundStudio(page)
              .locator('[data-testid="create-idea-spot"]')
              .getByRole('button', { name: execute, exact: true })
            if (await spot.isVisible().catch(() => false)) {
              await spot.click()
              return
            }
            const startBtn = byName(page, start).first()
            if (await startBtn.isVisible().catch(() => false)) {
              await startBtn.click()
              return
            }
            await dismissCompanionPageModal(page)
            await openMakeStep(foregroundStudio(page), 'plan')
            await page
              .locator(
                '[data-testid="sepzok-companion-page-modal"][data-page-id="light-app-plan"]',
              )
              .waitFor({ state: 'visible', timeout: 15_000 })
          },
        },
        {
          // Plan foot is a different list:「开始做」or the auto-make ask pair.
          actionId: 'plan-foot',
          type: 'move',
          title: t('studio.createPlan.start'),
          captureStill: true,
          run: async (page, session) => {
            const planModal = page.locator(
              '[data-testid="sepzok-companion-page-modal"][data-page-id="light-app-plan"]',
            )
            if (!(await planModal.isVisible().catch(() => false))) {
              await openMakeStep(foregroundStudio(page), 'plan')
              await planModal.waitFor({ state: 'visible', timeout: 15_000 })
            }
            const foot = await confirmCreatePlanStart(page, t, { revealOnly: true })
            if (!foot) {
              if (page.__androidSurface) return
              // Already past confirm — still frame the plan modal / plan page.
              const panel = page
                .locator(
                  '[data-testid="create-plan-panel"], [data-testid="create-plan-page"], [data-testid="sepzok-companion-page-modal"][data-page-id="light-app-plan"]',
                )
                .filter({ visible: true })
                .first()
              await panel.waitFor({ state: 'visible', timeout: 15_000 })
              return session.docClick(page, panel, {
                click: false,
                label: t('studio.createPlan.stepsLabel'),
              })
            }
            const labels = await visibleButtonLabels(
              page,
              [
                '[data-testid="create-plan-foot-actions"] button',
                '[data-testid="create-foot-confirm-open"]',
                '[data-testid="create-plan-confirm"]',
                '[data-testid="create-plan-auto-make-accept"]',
              ].join(', '),
            )
            const startLabel = t('studio.createPlan.start')
            const acceptLabel = t('studio.createPlan.autoMakeAccept')
            if (
              labels.length > 0 &&
              !labels.some(
                (label) => label.includes(startLabel) || label.includes(acceptLabel),
              )
            ) {
              // Opener chip alone is enough for the still when labels are short.
            }
            rememberDistinctButtonList(page, 'plan-foot', labels)
            return session.docClick(page, foot, {
              click: false,
              label: labels.join(' · ') || t('studio.createPlan.start'),
            })
          },
        },
        {
          actionId: 'plan-go',
          type: 'custom',
          title: t('studio.createPlan.start'),
          run: async (page) => {
            if (page.__androidSurface) {
              const stop = t('studio.menu.stop')
              // The plan turn still shows Stop. Skipping 开始做 there leaves
              // the blank starter in place. Wait until that turn is idle, then
              // confirm. confirmCreatePlanStart no-ops once the first version
              // is already on disk.
              await page.waitForFunction(
                (label) => {
                  const stopping = [...document.querySelectorAll('button')].some(
                    (el) =>
                      (el.textContent || '').trim() === label &&
                      el.getClientRects().length > 0,
                  )
                  if (stopping) return false
                  const files = window.__sepzokHostProbe?.studioPlanFiles?.() || {}
                  return Boolean(String(files['plans/1.md'] || '').trim())
                },
                stop,
                { timeout: 120_000 },
              )
              await confirmCreatePlanStart(page, t)
              await assertNoEmptyAppWriteGate(page)
              return
            }
            await confirmCreatePlanStart(page, t)
          },
        },
        {
          // Soft-copyright:「开始制作」图应是过程页，不是创意页上的按钮。
          actionId: 'process',
          type: 'move',
          title: t('studio.createIm.process'),
          captureStill: true,
          run: async (page, session) => {
            await openCreateProcessDrawer(page)
            const root = foregroundStudio(page)
            const processSurface = root
              .locator(
                '[data-testid="create-process-page"], [data-testid="create-process-drawer"], [data-testid="create-stage-process-log"]',
              )
              .filter({ visible: true })
              .first()
            await processSurface.waitFor({ state: 'visible', timeout: 20_000 })
            return session.docClick(page, processSurface, {
              click: false,
              label: '过程',
            })
          },
        },
        {
          actionId: 'preview-ready',
          type: 'custom',
          title: t('studio.createIm.preview'),
          run: async (page) => {
            await waitUsableExpensePreview(page, t, { skipIterateExercise: true })
          },
        },
      ]),
      'fill-preview': defineActions([
        {
          // Foot four keys + process (modal open → placement foot on process dock).
          actionId: 'page-bar',
          type: 'move',
          title: t('studio.createIm.ideaPage'),
          captureStill: true,
          run: async (page, session) => {
            const rootBar = foregroundStudio(page)
            await openMakeTab(rootBar)
            const dock = createPageSteps(rootBar)
            await dock.waitFor({ state: 'visible', timeout: 15_000 })
            const labels = await visibleButtonLabels(
              page,
              '[data-testid="create-page-steps"] button',
            )
            // Product labels from lightAppAttachment quick-commands (not
            // studio.createIm.preview which still says 测试/Test).
            const wants = [
              t('studio.createIm.ideaPage'),
              '计划',
              t('studio.createPlan.openPreview'),
              '运行',
            ]
            for (const want of wants) {
              if (!labels.some((label) => label.includes(want))) {
                throw new Error(
                  `create-expense: page bar missing "${want}" (${labels.join('|')})`,
                )
              }
            }
            return session.docClick(page, dock, {
              click: false,
              label: labels.join(' · '),
            })
          },
        },
        {
          // Process page: iterate_foot shows 增加能力 (composer always on).
          // Plan/preview pages may still offer 输入要求 via create-composer-reveal.
          actionId: 'iterate-bar',
          type: 'move',
          title: t('studio.createIm.iterateScope'),
          captureStill: true,
          run: async (page, session) => {
            const root = foregroundStudio(page)
            const scope = t('studio.createIm.iterateScope')
            const notes = t('studio.createIm.extraNotes')
            const tipDismiss = root.getByRole('button', {
              name: t('studio.tip.firstSuccessModify.dismiss'),
              exact: true,
            })
            if (await tipDismiss.isVisible().catch(() => false)) {
              await tipDismiss.click()
            }
            const panel = await ensureCreateFootConfirmOpen(page)
            const ideaScope = panel.locator(
              '[data-testid="create-foot-idea-scope"]',
            )
            const reveal = panel.locator(
              '[data-testid="create-composer-reveal"]',
            )
            let target = null
            if (await ideaScope.isVisible().catch(() => false)) {
              target = ideaScope
            } else if (await reveal.isVisible().catch(() => false)) {
              target = reveal
            } else {
              await openMakeStep(root, 'idea')
              const panelAgain = await ensureCreateFootConfirmOpen(page)
              const scoped = panelAgain.locator(
                '[data-testid="create-foot-idea-scope"]',
              )
              if (await scoped.isVisible().catch(() => false)) {
                target = scoped
              } else {
                const pageKeys = root.locator(
                  '[data-testid="create-open-idea"], [data-testid="create-open-plan"], [data-testid="create-open-preview"], [data-testid="create-open-run"]',
                )
                if ((await pageKeys.filter({ visible: true }).count()) >= 4) {
                  target = pageKeys.filter({ visible: true }).first()
                }
              }
            }
            if (!target) {
              const dump = await panel.locator('button').evaluateAll((nodes) =>
                nodes.map((el) => ({
                  tid: el.getAttribute('data-testid'),
                  text: (el.innerText || el.getAttribute('aria-label') || '')
                    .replace(/\s+/g, ' ')
                    .trim()
                    .slice(0, 40),
                })),
              )
              throw new Error(
                `create-expense: iterate confirm panel missing 增加能力/输入要求 (${JSON.stringify(dump)})`,
              )
            }
            const labels = await visibleButtonLabels(panel, 'button')
            const pageKeys =
              labels.includes('创意') ||
              labels.includes('Idea') ||
              labels.some((label) => label.includes(scope) || label.includes(notes))
            if (!pageKeys) {
              throw new Error(
                `create-expense: iterate panel missing scope/notes (${labels.join('|')})`,
              )
            }
            if (labels.some((label) => label.includes(start))) {
              throw new Error(
                `create-expense: iterate panel still shows "${start}" (${labels.join('|')})`,
              )
            }
            rememberDistinctButtonList(page, 'iterate-bar', labels)
            await assertCreateFootButtonRow(page)
            return session.docClick(page, target, {
              click: false,
              label: labels.join(' · '),
            })
          },
        },
        {
          // Open 增加能力 → scope panel restores action-bar 确定 (iterate_panel).
          actionId: 'iterate-scope',
          type: 'move',
          title: t('studio.createIm.iterateConfirm'),
          captureStill: true,
          run: async (page, session) => {
            const root = foregroundStudio(page)
            const panel = await ensureCreateFootConfirmOpen(page)
            const reveal = panel.locator(
              '[data-testid="create-composer-reveal"]',
            )
            if (await reveal.isVisible().catch(() => false)) {
              await reveal.click()
            }
            const panel2 = await ensureCreateFootConfirmOpen(page)
            const addCap = panel2.locator(
              '[data-testid="create-foot-idea-scope"]',
            )
            const confirmLabel = t('studio.createIm.iterateConfirm')
            if (await addCap.isVisible().catch(() => false)) {
              await addCap.click()
              const confirm = root
                .locator('.studio-create-im-commands')
                .getByRole('button', { name: confirmLabel })
              await confirm.waitFor({ state: 'visible', timeout: 8_000 })
              const bar = root.locator('.studio-create-im-commands').first()
              const labels = await visibleButtonLabels(
                page,
                '.studio-create-im-commands button',
              )
              if (!labels.some((label) => label.includes(confirmLabel))) {
                throw new Error(
                  `create-expense: iterate scope missing "${confirmLabel}" (${labels.join('|')})`,
                )
              }
              await assertCreateFootButtonRow(page)
              rememberDistinctButtonList(page, 'iterate-scope', labels)
              return session.docClick(page, bar, {
                click: false,
                label: labels.join(' · '),
              })
            }
            await openMakeTab(root)
            const pages = createPageSteps(root)
            await pages.first().waitFor({ state: 'visible', timeout: 8_000 })
            const labels = await visibleButtonLabels(
              page,
              '[data-testid="create-page-steps"] button',
            )
            if (labels.length < 4) {
              throw new Error(
                `create-expense: iterate scope missing page keys (${labels.join('|')})`,
              )
            }
            await assertCreateFootButtonRow(page)
            return session.docClick(page, pages.first(), {
              click: false,
              label: labels.join(' · '),
            })
          },
        },
        {
          actionId: 'iterate-restore',
          type: 'custom',
          title: t('studio.createIm.iterateConfirm'),
          run: async (page) => {
            const root = foregroundStudio(page)
            // iterate-scope already opened the scope panel; leave via 预览.
            if (
              await openMakeStep(root, 'preview')
                .then(() => true)
                .catch(() => false)
            ) {
              return
            }
            await finishIterateScope(page, t)
          },
        },
        {
          actionId: 'before',
          type: 'move',
          title: '记花销',
          captureStill: true,
          run: async (page, session) => {
            await assertLookPreviewCanOpenPlan(page, t)
            await openCreateLookPreview(page, t)
            const trialHint = page
              .locator(
                '.studio-create-preview-pane .preview-float-host.is-create-stage > .preview-trial-hint.is-stage-below',
              )
              .first()
            if (await trialHint.isVisible().catch(() => false)) {
              const insideWrap = await page
                .locator(
                  '.studio-create-preview-pane .preview-float-scene-wrap > .preview-trial-hint',
                )
                .count()
              if (insideWrap > 0) {
                throw new Error(
                  'create-expense: trial hint must stay outside scene-wrap so the glass keeps pointer events',
                )
              }
            }
            if (page.__androidSurface) {
              const preview = await connectAndroidLivePreview(page)
              if (!preview) {
                throw new Error(
                  'create-expense: android isolate preview not mounted before fill',
                )
              }
              try {
                const ready = await evalNativeLiveEntry(
                  preview,
                  `Boolean(document.querySelector('#amount'))`,
                )
                if (!ready) {
                  throw new Error(
                    'create-expense: native /live/ missing #amount before fill',
                  )
                }
              } finally {
                preview.close()
              }
              const pane = page
                .locator('[data-testid="create-preview-pane"]:not([hidden])')
                .first()
              return session.docClick(page, pane, {
                click: false,
                label: '金额',
              })
            }
            const frame = previewFrame(page)
            await frame.locator('#amount').waitFor({ state: 'visible', timeout: 30_000 })
            return session.docClick(page, frame.locator('#amount'), {
              click: false,
              label: '金额',
            })
          },
        },
        {
          actionId: 'fill',
          type: 'custom',
          title: '12 / 咖啡',
          run: async (page) => {
            if (
              !(await page
                .locator('[data-testid="create-preview-pane"]:not([hidden])')
                .count())
            ) {
              await openCreateLookPreview(page, t)
            }
            const stop = t('studio.menu.stop')
            await page.waitForFunction(
              (stopLabel) => {
                const transcript = document.querySelector('.studio-im-transcript')
                if (transcript?.getAttribute('aria-busy') === 'true') return false
                const sending = [...document.querySelectorAll('.studio-composer-send')].some(
                  (el) => (el.textContent || '').trim() === stopLabel,
                )
                if (sending) return false
                const files = window.__sepzokHostProbe?.studioPlanFiles?.() || {}
                const html = String(files['index.html'] || '')
                if (html.includes('pocket.expense.v1') || /id=["']amount["']/.test(html)) {
                  return true
                }
                const host = document.querySelector(
                  '.studio-session-host[data-park-mode="foreground"]',
                )
                const iframe = (host || document).querySelector('iframe.preview-frame')
                const doc =
                  iframe && 'srcdoc' in iframe ? String(iframe.srcdoc || '') : ''
                return doc.includes('pocket.expense.v1')
              },
              stop,
              { timeout: 30_000 },
            )
            if (page.__androidSurface) {
              const preview = await connectAndroidLivePreview(page)
              if (!preview) {
                throw new Error(
                  'create-expense: android isolate preview not mounted for fill',
                )
              }
              try {
                await typeExpensePreviewViaNativeCdp(preview)
              } finally {
                preview.close()
              }
              return
            }
            await typeExpensePreviewFields(page)
          },
        },
        {
          // Soft-copyright: fields must still show 12 / 咖啡 (before submit clears them).
          actionId: 'after',
          type: 'move',
          title: '12 / 咖啡',
          captureStill: true,
          run: async (page, session) => {
            if (page.__androidSurface) {
              const preview = await connectAndroidLivePreview(page)
              if (!preview) {
                throw new Error(
                  'create-expense: android isolate preview not mounted for after still',
                )
              }
              try {
                const snap = await evalNativeLiveEntry(
                  preview,
                  `(() => {
                    const amount = document.querySelector('#amount')
                    const note = document.querySelector('#note')
                    return {
                      amount:
                        amount instanceof HTMLInputElement ||
                        amount instanceof HTMLTextAreaElement
                          ? amount.value
                          : '',
                      note:
                        note instanceof HTMLInputElement ||
                        note instanceof HTMLTextAreaElement
                          ? note.value
                          : '',
                    }
                  })()`,
                )
                if (snap?.amount !== '12') {
                  throw new Error(
                    `create-expense: fill still wants amount 12, got "${snap?.amount}"`,
                  )
                }
                if (snap?.note !== '咖啡') {
                  throw new Error(
                    `create-expense: fill still wants note 咖啡, got "${snap?.note}"`,
                  )
                }
              } finally {
                preview.close()
              }
              const pane = page
                .locator('[data-testid="create-preview-pane"]:not([hidden])')
                .first()
              return session.docClick(page, pane, {
                click: false,
                label: '金额 12',
              })
            }
            const frame = previewFrame(page)
            const amount = frame.locator('#amount')
            const amountVal = await amount.inputValue()
            if (amountVal !== '12') {
              throw new Error(
                `create-expense: fill still wants amount 12, got "${amountVal}"`,
              )
            }
            const note = frame.locator('#note')
            if (await note.count()) {
              const noteVal = await note.inputValue()
              if (noteVal !== '咖啡') {
                throw new Error(
                  `create-expense: fill still wants note 咖啡, got "${noteVal}"`,
                )
              }
            }
            return session.docClick(page, amount, {
              click: false,
              label: '金额 12',
            })
          },
        },
        {
          actionId: 'submit',
          type: 'custom',
          title: '合计 12',
          run: async (page) => {
            if (page.__androidSurface) {
              const preview = await connectAndroidLivePreview(page)
              if (!preview) {
                throw new Error(
                  'create-expense: android isolate preview not mounted for submit',
                )
              }
              try {
                await submitExpensePreviewViaNativeCdp(preview)
              } finally {
                preview.close()
              }
              return
            }
            await submitExpensePreview(page)
            const text = (await previewFrame(page).locator('#sum').innerText()).trim()
            if (!text.includes('12')) {
              throw new Error(`create-expense: expected 合计 12, got ${text}`)
            }
          },
        },
      ]),
    },
    async assert(page) {
      if (page.__androidSurface) {
        const preview = await connectAndroidLivePreview(page)
        if (!preview) {
          throw new Error(
            'create-expense assert: android isolate preview not mounted',
          )
        }
        try {
          const sum = String(
            await evalNativeLiveEntry(
              preview,
              `document.getElementById('sum')?.textContent || ''`,
            ),
          )
          if (!sum.includes('12')) {
            throw new Error(`create-expense assert: expected 合计 12, got ${sum}`)
          }
        } finally {
          preview.close()
        }
        return
      }
      const sum = await previewFrame(page).locator('#sum').innerText()
      if (!sum.includes('12')) {
        throw new Error(`create-expense assert: expected 合计 12, got ${sum}`)
      }
      await page.setViewportSize({ width: 375, height: 812 })
      await assertPlanFloorGeometry(page, 375)
      await page.setViewportSize({ width: 430, height: 932 })
      await assertPlanFloorGeometry(page, 430)
      await page.setViewportSize({ width: 390, height: 844 })
      await openCreateLookPreview(page, t)
      await assertCreatePagerWraps(page)
      await assertCreateTranscript(page, t)
      await reopenPersistedChat(page, locale, t)
      await assertCreateTranscript(page, t)
    },
  }
}

module.exports = {
  createExpenseFlow,
  FLOW_KEYS,
  revealCreateTranscript,
  openCreateLookPreview,
  openCreatePlanEditor,
  confirmCreatePlanStart,
  waitCreatePlanAgentReady,
  waitCreatePlanConfirmReady,
  waitCreatePlanPin,
  assertExpenseTaskPlanFile,
  assertUserTurn,
  typeExpensePreviewFields,
  submitExpensePreview,
  visibleAskButtons,
  waitUsableExpensePreview,
  assertNoEmptyAppWriteGate,
  previewFrame,
  BRIEF_PROMPT,
  openCreateFromHome,
  typeCreateComposer,
  revealCreateComposer,
  dismissCompanionPageModal,
  prepareEmptyCreate,
  prepareIdeaCreate,
  clickSendUntilStartMaking,
  sendBriefNotesUntilStartMaking,
  startMakingFromBriefNotes,
  fillExpensePreview,
  leaveToHomeDock,
}
