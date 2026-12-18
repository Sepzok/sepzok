// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const {
  gotoHost,
  waitDock,
  tab,
  openCreateCatalog,
  waitChatsSurface,
  foregroundStudio,
  dismissLegalReconsent,
} = require('../host.js')
const {
  typeCreateComposer,
  confirmCreatePlanStart,
} = require('../create-expense/index.js')
const { assertCatalogIconSet } = require('../create-action-pair/index.js')
const { openMakeTab } = require('../createTabs.js')

assertKeyInBothLocales('studio.action.send')
assertKeyInBothLocales('prompts.capabilityGrant.confirm')
assertKeyInBothLocales('chrome.common.close')

const PROVIDE_BRIEF =
  '做一个笔记轻应用，名称用记一条。先调用 update_create_plan，至少两条能勾步骤：1 本页能写下并记下句子 2 其它轻应用送来一句时调用 sepzok.quickAction.consume（动作 write），把 arguments.text 列入已记下并写来源其它应用送来。icon 必须含 id、color、background（#rrggbb）。同一轮接着写应用文件。必须 set_meta({ quickActions: [{ id: "write", label: "记下" }] })。源码必须出现字符串 quickAction.consume。不要提问，不要手机外框。'

const PLAN_THEN_CONSUME =
  '先调用 update_create_plan 写至少两条能勾步骤，icon 必须含 id、color、background（#rrggbb）。同一轮写应用文件。必须 set_meta({ quickActions: [{ id: "write", label: "记下" }] })。其它应用送来一句时调用 sepzok.quickAction.consume，动作为 write。源码必须出现 quickAction.consume。'

const PLAN_THEN_INVOKE =
  '先调用 update_create_plan 写至少两条能勾步骤，icon 必须含 id、color、background（#rrggbb）。同一轮写应用文件。必须 set_meta.requestedCapabilities 指向刚才那个笔记应用的 light: 或 pkg: 连接，capabilities 含 write。送到时调用 sepzok.capability.invoke。源码必须出现 capability.invoke。'

/** Retired DeepSeek ids → canonical API id (mirror src/lib/llm/deepseekModels.ts). */
function canonicalByokModel(model) {
  const raw = String(model || '').trim() || 'deepseek-flash'
  const aliases = {
    'deepseek-chat': 'deepseek-flash',
    'deepseek-reasoner': 'deepseek-flash',
    'deepseek-v4-flash': 'deepseek-flash',
    'deepseek-v4-flash-vision-exp': 'deepseek-flash',
  }
  return aliases[raw] || raw
}

function byokCreds() {
  const {
    applyCloudLlmToByokEnv,
  } = require('../../load-cloud-llm-env.cjs')
  applyCloudLlmToByokEnv()
  const apiKey = String(
    process.env.POCKET_E2E_BYOK_KEY ||
      process.env.CLOUD_LLM_API_KEY ||
      process.env.VITE_OPENAI_API_KEY ||
      '',
  ).trim()
  const baseUrl = String(
    process.env.POCKET_E2E_BYOK_BASE ||
      process.env.CLOUD_LLM_BASE_URL ||
      process.env.VITE_OPENAI_API_BASE ||
      'https://api.deepseek.com/v1',
  )
    .trim()
    .replace(/\/$/, '')
  const model = canonicalByokModel(
    process.env.POCKET_E2E_BYOK_MODEL ||
      process.env.CLOUD_LLM_MODEL ||
      process.env.VITE_OPENAI_MODEL ||
      'deepseek-flash',
  )
  return { apiKey, baseUrl, model }
}

/**
 * Page-side BYOK seed. Runs in init script and again after boot so
 * applyAfterCloudSession cannot leave empty/official-only settings.
 * @param {{ apiKey: string, baseUrl: string, model: string }} creds
 */
function byokStoragePayload(creds) {
  return {
    apiKey: creds.apiKey,
    baseUrl: creds.baseUrl,
    model: creds.model,
  }
}

/**
 * @param {{ apiKey: string, baseUrl: string, model: string }} creds
 */
function writeByokIntoLocalStorage(creds) {
  const { apiKey, baseUrl, model } = creds
  // Prefer own AI for this e2e session so catch-up does not flip bindings.
  localStorage.setItem('sepzok.cloud.preferOfficial.v1', '0')
  localStorage.setItem('sepzok.ai.byokUi', '1')
  // Already-migrated → migrateByokToOfficialOnce is a no-op.
  localStorage.setItem('sepzok.ai.migratedByokToOfficial.v1', '1')
  const models = [...new Set([model, 'deepseek-flash', 'deepseek-v4-pro'])]
  const bindings = {
    turbo: { providerId: 'byok_deepseek', modelId: model },
    standard: { providerId: 'byok_deepseek', modelId: model },
    siege: { providerId: 'byok_deepseek', modelId: model },
    uncapped: { providerId: 'byok_deepseek', modelId: model },
  }
  const textBindings = { ...bindings }
  localStorage.setItem(
    'sepzok.settings.v1',
    JSON.stringify({
      providers: [
        {
          id: 'byok_deepseek',
          kind: 'chat_completions',
          name: 'DeepSeek',
          baseUrl,
          apiKey,
          models: models.map((id) => ({
            id,
            billingEnabled: true,
            billingMethod: 'cny_token',
          })),
        },
      ],
      effortBindings: bindings,
      configSets: {
        default: {
          id: 'default',
          name: 'default',
          isDefault: true,
          bindings: {
            text: textBindings,
          },
        },
      },
      aiTransport: 'byok',
    }),
  )
  const raw = localStorage.getItem('sepzok.settings.v1') || ''
  let keyLen = 0
  let transport = ''
  try {
    const parsed = JSON.parse(raw)
    transport = String(parsed.aiTransport || '')
    const byok = (parsed.providers || []).find((p) => p && p.id === 'byok_deepseek')
    keyLen = String((byok && byok.apiKey) || '').length
  } catch {
    /* ignore */
  }
  return { keyLen, transport, preferOfficial: localStorage.getItem('sepzok.cloud.preferOfficial.v1') }
}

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
 * @param {import('playwright').Page} page
 * @param {ReturnType<typeof byokCreds>} creds
 */
async function seedByok(page, creds) {
  await page.addInitScript(writeByokIntoLocalStorage, byokStoragePayload(creds))
}

/**
 * Re-apply after host boot (session mock + afterLogin may rewrite settings).
 * @param {import('playwright').Page} page
 * @param {ReturnType<typeof byokCreds>} creds
 */
async function ensureByokLive(page, creds) {
  const snap = await page.evaluate(
    writeByokIntoLocalStorage,
    byokStoragePayload(creds),
  )
  if (!snap || snap.keyLen < 8 || snap.transport !== 'byok') {
    throw new Error(
      `create-action-pair-byok: BYOK seed failed after boot ${JSON.stringify(snap)}`,
    )
  }
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function openCreateNoReplay(page, locale, origin) {
  await gotoHost(page, origin, { locale, auth: 'session' })
  await waitDock(page, locale)
  const replay = await page.evaluate(() =>
    Boolean(window.__sepzokHostProbe?.createReplayActive?.()),
  )
  if (replay) {
    throw new Error('create-action-pair-byok: replay plugin is on')
  }
  await openCreateCatalog(page)
  const newChat = page.locator('[data-guide-target="new-chat"]').filter({ visible: true })
  await newChat.first().waitFor({ state: 'visible', timeout: 15_000 })
  await newChat.first().click()
  await page.locator('.studio-create-sheet').waitFor({ state: 'visible', timeout: 30_000 })
  // Light-app companion enter(idea) is async after sheet mount.
  await page
    .waitForFunction(
      () =>
        Boolean(
          document.querySelector(
            '[data-testid="sepzok-companion-page-modal"][data-page-id="light-app-idea"]',
          ) ||
            document.querySelector('[data-testid="create-idea-brief"]') ||
            document.querySelector('[data-testid="create-inspire-open"]') ||
            document.querySelector('[data-testid="create-page-tabs"]'),
        ),
      null,
      { timeout: 20_000 },
    )
    .catch(() => {})
}

/**
 * @param {import('playwright').Page} page
 */
async function assertCreateBenchEmpty(page) {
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
    throw new Error(`create-action-pair-byok: leftover tabs ${leftover.join(', ')}`)
  }
  // Companion-modal create: empty landing is idea modal + base chat; sheet-level
  // work stage only appears while making — do not require create-work-stage.
  const stage = root.locator('[data-testid="create-work-stage"]')
  if ((await stage.count()) > 0) {
    const occupancy = await stage.first().getAttribute('data-occupancy')
    if (occupancy === 'plan') {
      throw new Error('create-action-pair-byok: empty create used plan occupancy')
    }
  }
  const sheet = root.locator('.studio-create-sheet').filter({ visible: true })
  if (!(await sheet.isVisible().catch(() => false))) {
    throw new Error('create-action-pair-byok: create sheet not visible')
  }
  const confirm = root.locator('[data-testid="create-plan-confirm"]')
  if (await confirm.isVisible().catch(() => false)) {
    throw new Error('create-action-pair-byok: start-gate confirm visible before send')
  }
}

/**
 * @param {import('playwright').Page} page
 */
async function dismissCreateOverlay(page) {
  const close = foregroundStudio(page).locator(
    '[data-testid="create-drawer-close"]',
  )
  if (await close.isVisible().catch(() => false)) {
    await close.click().catch(() => {})
  }
  await dismissLegalReconsent(page)
  const backdrop = page.locator('.modal-backdrop').filter({ visible: true })
  if ((await backdrop.count()) > 0) {
    // Non-legal Modal: product cancel via Escape / backdrop, never DOM remove.
    await page.keyboard.press('Escape').catch(() => {})
    await backdrop
      .first()
      .waitFor({ state: 'hidden', timeout: 2_000 })
      .catch(() => {})
  }
}

/**
 * DOM click — Playwright mouse can fail when the foot is scrolled off
 * (making / process dock / keyboard), even with force:true.
 * @param {import('playwright').Locator} loc
 */
async function clickComposerControl(loc) {
  const ok = await loc
    .evaluate((el) => {
      if (typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      }
      /** @type {HTMLElement} */ (el).click()
      return true
    })
    .catch(() => false)
  if (!ok) {
    throw new Error('create-action-pair-byok: composer control click failed')
  }
}

/**
 * Recovery send after overlays. Fill first (empty draft hides Send), then
 * wait out Stop if the loop is busy, then DOM-click Send.
 * @param {import('playwright').Page} page
 * @param {string} text
 */
async function fillAndSendCreate(page, text) {
  await dismissLegalReconsent(page)
  const backdrop = page.locator('.modal-backdrop').filter({ visible: true })
  if ((await backdrop.count()) > 0) {
    const processModal = page.locator('.studio-im-process-modal').filter({ visible: true })
    if ((await processModal.count()) > 0) {
      await page.keyboard.press('Escape').catch(() => {})
    }
  }
  const sheet = foregroundStudio(page)
    .locator('.studio-create-sheet')
    .or(page.locator('.studio-create-sheet').last())
    .first()
  await sheet.waitFor({ state: 'attached', timeout: 15_000 })
  const box = sheet.locator('.studio-create-sheet-foot textarea').first()
  if (!(await box.isVisible().catch(() => false))) {
    const toggle = sheet.locator(
      '.studio-create-sheet-foot .voice-first-composer-toggle',
    )
    if (await toggle.count()) {
      await clickComposerControl(toggle.first()).catch(() => {})
    }
  }
  try {
    await box.waitFor({ state: 'visible', timeout: 12_000 })
  } catch (err) {
    const dump = await page.evaluate(() => {
      const hosts = [...document.querySelectorAll('.studio-session-host')].map(
        (el) => ({
          park: el.getAttribute('data-park-mode'),
          appId: el
            .querySelector('.studio-create-sheet')
            ?.getAttribute('data-app-id'),
        }),
      )
      const fg = document.querySelector(
        '.studio-session-host[data-park-mode="foreground"]',
      )
      const foot = fg?.querySelector('.studio-create-sheet-foot')
      return {
        hosts,
        park: fg?.getAttribute('data-park-mode') || null,
        occupancy: fg
          ?.querySelector('[data-testid="create-work-stage"]')
          ?.getAttribute('data-occupancy'),
        making: Boolean(fg?.querySelector('[data-testid="create-stage-making"]')),
        processLog: Boolean(
          fg?.querySelector('[data-testid="create-stage-process-log"]'),
        ),
        footHtml: (foot?.innerHTML || '').slice(0, 500),
        send: fg?.querySelector('.studio-create-sheet-foot .studio-composer-send')
          ?.textContent,
      }
    })
    throw new Error(
      `create-action-pair-byok: composer missing ${JSON.stringify(dump)}\n${err}`,
    )
  }
  await box.fill(text, { force: true, timeout: 8_000 })
  const value = await box.inputValue()
  if (value !== text) {
    await box.evaluate((el, next) => {
      const node = /** @type {HTMLTextAreaElement} */ (el)
      const proto = Object.getOwnPropertyDescriptor(
        window.HTMLTextAreaElement.prototype,
        'value',
      )
      proto?.set?.call(node, next)
      node.dispatchEvent(new Event('input', { bubbles: true }))
      node.dispatchEvent(new Event('change', { bubbles: true }))
    }, text)
  }
  const sendBtn = sheet.locator('.studio-create-sheet-foot .studio-composer-send').first()
  await sendBtn.waitFor({ state: 'attached', timeout: 8_000 })
  await page
    .waitForFunction(
      () => {
        const fg = document.querySelector(
          '.studio-session-host[data-park-mode="foreground"]',
        )
        const send = fg?.querySelector(
          '.studio-create-sheet-foot .studio-composer-send',
        )
        if (!send) return false
        return !/停止|Stop/i.test(send.textContent || '')
      },
      null,
      { timeout: 90_000 },
    )
    .catch(() => {})
  const sendLabel = ((await sendBtn.textContent()) || '').trim()
  if (/停止|Stop/i.test(sendLabel)) {
    throw new Error(
      `create-action-pair-byok: composer still Stop after wait (${sendLabel})`,
    )
  }
  await clickComposerControl(sendBtn)
}

/**
 * @param {import('playwright').Page} page
 */
function pinnedCreateSheet(page, appId) {
  if (appId) {
    return page.locator(`.studio-create-sheet[data-app-id="${appId}"]`).first()
  }
  return page.locator('.studio-create-sheet').last()
}

/**
 * @param {import('playwright').Page} page
 * @param {RegExp} needle
 * @param {{ byok: number, official: number }} [hops]
 * @param {'zh-CN' | 'en'} [locale]
 */
async function waitByokPreview(page, needle, hops, locale = 'zh-CN') {
  const deadline = Date.now() + 420_000
  const started = Date.now()
  let previewSince = 0
  let planNudged = false
  let planConfirmed = false
  let lastNeedleNudge = 0
  let needleNudges = 0
  let lastHopTotal = hops ? hops.byok + hops.official : 0
  let hopAt = Date.now()
  const t = (key) => hostCopy(locale, key)
  const startSheet = foregroundStudio(page)
    .locator('.studio-create-sheet')
    .or(page.locator('.studio-create-sheet').last())
  await startSheet.first().waitFor({ state: 'attached', timeout: 15_000 })
  const appId = await startSheet.first().getAttribute('data-app-id')
  const sheet = pinnedCreateSheet(page, appId)
  const planHint = needle.test('quickAction.consume')
    ? PLAN_THEN_CONSUME
    : PLAN_THEN_INVOKE
  while (Date.now() < deadline) {
    if (hops && Date.now() - started > 90_000 && hops.byok < 1) {
      const dump = await page.evaluate(() => {
        const raw = localStorage.getItem('sepzok.settings.v1') || ''
        let transport = ''
        let keyLen = 0
        let standardProvider = ''
        try {
          const parsed = JSON.parse(raw)
          transport = String(parsed.aiTransport || '')
          const byok = (parsed.providers || []).find((p) => p.id === 'byok_deepseek')
          keyLen = String((byok && byok.apiKey) || '').length
          standardProvider = String(
            (parsed.effortBindings &&
              parsed.effortBindings.standard &&
              parsed.effortBindings.standard.providerId) ||
              '',
          )
        } catch {
          /* ignore */
        }
        const err =
          document.querySelector('.studio-composer-error, .studio-banner-error')
            ?.textContent || ''
        return {
          transport,
          keyLen,
          standardProvider,
          preferOfficial: localStorage.getItem('sepzok.cloud.preferOfficial.v1'),
          err: String(err).slice(0, 200),
        }
      })
      throw new Error(
        `create-action-pair-byok: no BYOK chat/completions after 90s (official=${hops.official}) dump=${JSON.stringify(dump)}`,
      )
    }
    const hopTotal = hops ? hops.byok + hops.official : 0
    if (hopTotal !== lastHopTotal) {
      lastHopTotal = hopTotal
      hopAt = Date.now()
    }
    const occupancy = await sheet
      .locator('[data-testid="create-work-stage"]')
      .getAttribute('data-occupancy', { timeout: 2_000 })
      .catch(() => null)
    // Plan is companion-modal only; sheet occupancy 'plan' should not appear.
    if (occupancy === 'plan') {
      throw new Error('create-action-pair-byok: plan occupied the work stage')
    }
    await dismissLegalReconsent(page)
    const files = await page.evaluate(
      () => window.__sepzokHostProbe?.studioPlanFiles?.() || {},
    )
    const meta = await page.evaluate(
      () => window.__sepzokHostProbe?.studioAppMeta?.() || null,
    )
    const emptyStarter = String(files['index.html'] || '').includes(
      'data-pocket-empty-starter',
    )
    if (
      !planConfirmed &&
      meta?.createPlanUsable &&
      emptyStarter &&
      Date.now() - started > 8_000
    ) {
      planConfirmed = true
      await confirmCreatePlanStart(page, t, { skipExpensePlanAssert: true }).catch(
        () => {
          planConfirmed = false
        },
      )
    }
    const blob = Object.values(files).join('\n')
    const pane = sheet.locator('[data-testid="create-preview-pane"]')
    const modalPreview = page.locator(
      '[data-testid="sepzok-companion-page-modal"][data-page-id="light-app-preview"]',
    )
    const previewUp =
      (occupancy === 'preview' && (await pane.count().catch(() => 0)) > 0) ||
      (await modalPreview.isVisible().catch(() => false))
    const filesOk = needle.test(blob)
    const metaOk = needle.test('quickAction.consume')
      ? Boolean(meta?.quickActionIds?.includes('write'))
      : Boolean(
          meta?.requestedConnectionIds?.some((id) =>
            /^(pkg:|light:)/.test(String(id || '')),
          ),
        )
    // Companion path: files + meta are the contract; preview may stay modal-only.
    if (filesOk && metaOk && (previewUp || Object.keys(files).length >= 2)) {
      return { files, appId, meta }
    }
    const hasPlanDoc = Boolean(files['plans/1.md'] || files['plan.md'])
    const failures = await page.evaluate(
      () => window.__sepzokHostProbe?.studioToolFailures?.() || [],
    )
    const gated = failures.some((row) =>
      /plans\/1\.md|update_create_plan/.test(String(row?.error || '')),
    )
    const stalled = Date.now() - hopAt > 40_000
    if (
      !planNudged &&
      !hasPlanDoc &&
      Date.now() - started > 40_000 &&
      (gated || stalled)
    ) {
      planNudged = true
      await fillAndSendCreate(page, planHint)
    }
    if (previewUp) {
      if (!previewSince) previewSince = Date.now()
      if (
        needleNudges < 4 &&
        Date.now() - previewSince > 20_000 &&
        Date.now() - lastNeedleNudge > 45_000
      ) {
        lastNeedleNudge = Date.now()
        needleNudges += 1
        await fillAndSendCreate(page, planHint)
      }
    } else {
      previewSince = 0
    }
    await page.waitForTimeout(500)
  }
  const dump = await page.evaluate(() => {
    const probe = window.__sepzokHostProbe
    const files = probe?.studioPlanFiles?.() || {}
    const blob = Object.values(files).join('\n')
    return {
      occupancy: document
        .querySelector('[data-testid="create-work-stage"]')
        ?.getAttribute('data-occupancy'),
      paths: Object.keys(files),
      hasConsume: /quickAction\.consume/.test(blob),
      hasInvoke: /capability\.invoke/.test(blob),
      meta: probe?.studioAppMeta?.() || null,
      blob: blob.slice(0, 800),
      jsHeads: Object.fromEntries(
        Object.entries(files)
          .filter(([path]) => /\.js$/i.test(path))
          .map(([path, body]) => [path, String(body).slice(0, 240)]),
      ),
      ask: document.querySelector('.studio-ask-hud')?.textContent || '',
      failures: (probe?.studioToolFailures?.() || []).slice(0, 6),
    }
  })
  throw new Error(
    `create-action-pair-byok: no preview matching ${needle} hops=${JSON.stringify(hops || {})}\n${JSON.stringify(dump)}`,
  )
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function clickUse(page, locale, appId) {
  await openMakeTab(page.locator('.studio-create-sheet').first())
  const btn = page.locator('[data-testid="create-open-run"]')
  await btn.first().waitFor({ state: 'attached', timeout: 30_000 })
  await btn.first().evaluate((el) => {
    if (el instanceof HTMLElement) el.click()
  })
  const sheetGone = Date.now() + 20_000
  while (Date.now() < sheetGone) {
    const open = await sheet.isVisible().catch(() => false)
    if (!open) break
    await page.waitForTimeout(200)
  }
  await page
    .waitForFunction(
      () => {
        const hist =
          history.state && typeof history.state === 'object' ? history.state : {}
        return hist.view === 'home' || hist.view === 'scene' || hist.view === 'run'
      },
      { timeout: 15_000 },
    )
    .catch(() => {})
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 * @param {string} [notAppId]
 */
async function openNewCreate(page, locale, notAppId) {
  void locale
  await openCreateCatalog(page)
  const newChat = page
    .locator('[data-guide-target="new-chat"]')
    .filter({ visible: true })
  await newChat.first().waitFor({ state: 'visible', timeout: 15_000 })
  await newChat.first().click()
  const sheet = foregroundStudio(page).locator('.studio-create-sheet')
  await sheet.waitFor({ state: 'visible', timeout: 30_000 })
  if (notAppId) {
    await page.waitForFunction(
      (id) => {
        const host = document.querySelector(
          '.studio-session-host[data-park-mode="foreground"] .studio-create-sheet',
        )
        const cur = host?.getAttribute('data-app-id') || ''
        return Boolean(host) && cur !== id
      },
      notAppId,
      { timeout: 20_000 },
    )
  }
  await assertCreateBenchEmpty(page)
  await dismissCreateOverlay(page)
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
function createActionPairByokFlow(locale) {
  const send = hostCopy(locale, 'studio.action.send')
  return {
    id: `create-action-pair-byok-${locale}`,
    flowId: 'create-action-pair-byok',
    title: locale === 'en' ? 'BYOK create caller and callee' : '自备密钥 做出调用一对',
    needs: locale === 'en' ? 'byok-en' : 'byok',
    locale,
    auth: 'session',
    chapterTitles: {
      create: locale === 'en' ? 'Create pair' : '做出一对',
    },
    stepMeta: [
      { stepId: 'provide', title: send, chapterId: 'create' },
      { stepId: 'invoke', title: send, chapterId: 'create' },
      {
        stepId: 'grant-send',
        title: hostCopy(locale, 'prompts.capabilityGrant.confirm'),
        chapterId: 'create',
      },
    ],
    async prepareState(page, _session, ctx) {
      const creds = byokCreds()
      if (!creds.apiKey) {
        throw new Error('create-action-pair-byok: missing BYOK key')
      }
      await seedByok(page, creds)
      await openCreateNoReplay(page, locale, ctx.origin)
      // Boot + afterLogin may rewrite AI settings; pin BYOK again before send.
      await ensureByokLive(page, creds)
      await assertCreateBenchEmpty(page)
      return { creds, line: `下午三点开会 ${Date.now()}` }
    },
    steps: {
      provide: defineActions([
        {
          actionId: 'make-provide',
          type: 'custom',
          title: locale === 'en' ? 'Make the notes app' : '做出记一条',
          run: async (page, _session, state) => {
            await ensureByokLive(page, state.creds)
            const hops = { byok: 0, official: 0 }
            const onReq = (req) => {
              const url = req.url()
              if (/\/v1\/llm(?:\?|$)/.test(url)) hops.official += 1
              if (/chat\/completions/.test(url) && !/\/v1\/llm/.test(url)) hops.byok += 1
            }
            page.on('request', onReq)
            await typeCreateComposer(page, PROVIDE_BRIEF)
            const sendBtn = foregroundStudio(page).locator(
              '.studio-create-sheet-foot .studio-composer-send',
            )
            await clickComposerControl(sendBtn.first())
            try {
              // Companion-modal create: making/preview may live in process dock /
              // preview modal — waitByokPreview already covers plan confirm + files.
              const { files, appId } = await waitByokPreview(
                page,
                /quickAction\.consume/,
                hops,
                locale,
              )
              if (hops.byok < 1) {
                throw new Error(
                  `create-action-pair-byok: provide create did not hit BYOK chat/completions (official=${hops.official})`,
                )
              }
              if (!/quickAction\.consume/.test(Object.values(files).join('\n'))) {
                throw new Error(
                  'create-action-pair-byok: provide files missing consume',
                )
              }
              await assertCatalogIconSet(page, 'create-action-pair-byok')
              state.provideId =
                appId ||
                (await page.locator('.studio-create-sheet').last().getAttribute('data-app-id'))
              if (!state.provideId) {
                throw new Error('create-action-pair-byok: missing provide app id')
              }
              await clickUse(page, locale, state.provideId)
            } finally {
              page.off('request', onReq)
            }
          },
        },
      ]),
      invoke: defineActions([
        {
          actionId: 'make-invoke',
          type: 'custom',
          title: locale === 'en' ? 'Make the caller' : '做出调用方',
          run: async (page, _session, state) => {
            await openNewCreate(page, locale, state.provideId)
            await ensureByokLive(page, state.creds)
            const connectionId = `light:${state.provideId}`
            const brief =
              `做一个调用记一条的轻应用。先调用 update_create_plan，至少两条能勾步骤：1 输入一句 2 点送到后用 sepzok.capability.invoke('${connectionId}', 'write', { text }) 一次性送到刚才那个笔记应用。icon 必须含 id、color、background（#rrggbb）。同一轮接着写应用文件。set_meta.requestedCapabilities 使用 connectionId ${connectionId}、capabilities write。源码必须出现字符串 capability.invoke。不要提问，不要手机外框。`
            const hops = { byok: 0, official: 0 }
            const onReq = (req) => {
              const url = req.url()
              if (/\/v1\/llm(?:\?|$)/.test(url)) hops.official += 1
              if (/chat\/completions/.test(url) && !/\/v1\/llm/.test(url)) hops.byok += 1
            }
            page.on('request', onReq)
            await typeCreateComposer(page, brief)
            const sendBtn = foregroundStudio(page).locator(
              '.studio-create-sheet-foot .studio-composer-send',
            )
            await clickComposerControl(sendBtn.first())
            try {
              const { files, appId } = await waitByokPreview(
                page,
                /capability\.invoke/,
                hops,
                locale,
              )
              if (hops.byok < 1) {
                throw new Error(
                  `create-action-pair-byok: invoke create did not hit BYOK (official=${hops.official})`,
                )
              }
              const blob = Object.values(files).join('\n')
              if (!/capability\.invoke/.test(blob)) {
                throw new Error(
                  'create-action-pair-byok: invoke files missing capability.invoke',
                )
              }
              await assertCatalogIconSet(page, 'create-action-pair-byok')
              state.invokeId =
                appId ||
                (await page.locator('.studio-create-sheet').last().getAttribute('data-app-id'))
              if (!state.invokeId) {
                throw new Error('create-action-pair-byok: missing invoke app id')
              }
              await clickUse(page, locale, state.invokeId)
            } finally {
              page.off('request', onReq)
            }
          },
        },
      ]),
      'grant-send': defineActions([
        {
          actionId: 'grant-and-send',
          type: 'custom',
          title: locale === 'en' ? 'Allow and send' : '允许并送达',
          captureStill: true,
          run: async (page, _session, state) => {
            const opened = await page.evaluate((appId) => {
              return window.__sepzokHostProbe.openApp(appId)
            }, state.invokeId)
            if (!opened || opened.ok !== true) {
              throw new Error(
                `create-action-pair-byok: openApp failed ${JSON.stringify(opened)}`,
              )
            }
            const allow = hostCopy(locale, 'prompts.capabilityGrant.confirm')
            const btn = page
              .getByRole('button', { name: allow, exact: true })
              .filter({ visible: true })
            const grantDeadline = Date.now() + 20_000
            while (Date.now() < grantDeadline) {
              if ((await btn.count()) > 0) {
                const dialog = page.getByRole('dialog').filter({ visible: true })
                const body =
                  (await dialog.first().innerText().catch(() => '')) || ''
                if (/密码|密钥|password|api key/i.test(body)) {
                  throw new Error(
                    'create-action-pair-byok: grant mentions secrets',
                  )
                }
                await btn.first().click()
                break
              }
              await page
                .evaluate((appId) => {
                  return window.__sepzokHostProbe.grantRequested(appId)
                }, state.invokeId)
                .catch(() => null)
              await page.waitForTimeout(400)
            }
            await page
              .getByRole('dialog')
              .filter({ visible: true })
              .first()
              .waitFor({ state: 'hidden', timeout: 10_000 })
              .catch(() => {})
            const frameDeadline = Date.now() + 20_000
            let frame = runAppFrame(page)
            let field = frame
              .locator(
                '#text, textarea, [contenteditable="true"], input:not([type="hidden"]):not([type="button"]):not([type="submit"])',
              )
              .filter({ visible: true })
              .last()
            while (Date.now() < frameDeadline) {
              try {
                await field.waitFor({ state: 'visible', timeout: 3_000 })
                break
              } catch {
                frame = runAppFrame(page)
                field = frame
                  .locator(
                    '#text, textarea, [contenteditable="true"], input:not([type="hidden"]):not([type="button"]):not([type="submit"])',
                  )
                  .filter({ visible: true })
                  .last()
              }
            }
            await field.waitFor({ state: 'visible', timeout: 15_000 })
            await field.click().catch(() => {})
            await field.fill(state.line).catch(() => {})
            await field.evaluate((el, text) => {
              if (
                el instanceof HTMLTextAreaElement ||
                el instanceof HTMLInputElement
              ) {
                el.value = text
                el.dispatchEvent(new Event('input', { bubbles: true }))
                el.dispatchEvent(new Event('change', { bubbles: true }))
                return
              }
              el.textContent = text
              el.dispatchEvent(new Event('input', { bubbles: true }))
            }, state.line)
            const typed = await field
              .inputValue()
              .catch(() => field.innerText())
            if (!String(typed || '').includes(state.line)) {
              const dump = await frame.locator('body').innerText().catch(() => '')
              throw new Error(
                `create-action-pair-byok: caller field still ${JSON.stringify(typed)} dump=${JSON.stringify(dump.slice(0, 300))}`,
              )
            }
            // Real LLM labels vary: 送到 / 送到笔记 / Send / Send to notes.
            const sendBtn = frame.locator('#btn-send').or(
              frame.getByRole('button').filter({ hasText: /送到|发送|Send/i }),
            )
            try {
              await sendBtn.first().waitFor({ state: 'visible', timeout: 8_000 })
            } catch (err) {
              const labels = await frame
                .locator('button, [type="submit"], [role="button"]')
                .allInnerTexts()
                .catch(() => [])
              throw new Error(
                `create-action-pair-byok: no send control ${JSON.stringify(labels)}\n${err}`,
              )
            }
            const activeBefore = await page.evaluate(() => {
              const sheet = document.querySelector(
                '.runner-shell:not(.runner-shell-home) [data-app-id]',
              )
              return sheet?.getAttribute('data-app-id') || null
            })
            await sendBtn.first().evaluate((el) => {
              if (el instanceof HTMLElement) el.click()
            })
            const noticeWait = Date.now() + 12_000
            /** @type {string[]} */
            const issues = []
            let sawNotice = false
            let deliveredInFrame = false
            while (Date.now() < noticeWait) {
              const grantBtn = page
                .getByRole('button', { name: allow, exact: true })
                .filter({ visible: true })
              if ((await grantBtn.count()) > 0) {
                await grantBtn.first().click().catch(() => {})
              }
              const frameText = await runAppFrame(page)
                .locator('body')
                .innerText()
                .catch(() => '')
              if (String(frameText || '').includes(state.line)) {
                deliveredInFrame = true
              }
              const notice = page.locator('[data-testid="port-host-notice"]')
              if (await notice.isVisible().catch(() => false)) {
                sawNotice = true
                const viewBtn = page.locator(
                  '[data-testid="port-host-notice-view"]',
                )
                if (!(await viewBtn.isVisible().catch(() => false))) {
                  issues.push('notice visible without view button')
                }
                const activeAfter = await page.evaluate(() => {
                  const sheet = document.querySelector(
                    '.runner-shell:not(.runner-shell-home) [data-app-id]',
                  )
                  return sheet?.getAttribute('data-app-id') || null
                })
                const callerStill = await runAppFrame(page)
                  .locator('#btn-send, #text')
                  .first()
                  .isVisible()
                  .catch(() => false)
                // Real BYOK apps may open the callee after a successful
                // deliver. Stay-on-caller is preferred; already-on-callee
                // with the line is also success.
                if (
                  !callerStill &&
                  !(
                    deliveredInFrame &&
                    activeAfter &&
                    activeAfter === state.provideId
                  )
                ) {
                  if (
                    activeBefore &&
                    activeAfter &&
                    activeAfter !== activeBefore &&
                    activeAfter === state.provideId
                  ) {
                    // Jumped to notes — treat as delivered if line is there.
                    if (!deliveredInFrame) {
                      issues.push('caller run frame gone after invoke')
                    }
                  } else if (!deliveredInFrame) {
                    issues.push('caller run frame gone after invoke')
                  }
                }
                break
              }
              await page.waitForTimeout(250)
            }
            if (deliveredInFrame && !sawNotice) {
              // Host opened the notes app with the line; no toast path.
              return
            }
            if (!sawNotice) {
              issues.push('no port-host-notice after invoke')
            }
            if (issues.length) {
              const callerDump = await runAppFrame(page)
                .locator('body')
                .innerText()
                .catch(() => '')
              throw new Error(
                `create-action-pair-byok: ${issues.join('; ')} caller=${JSON.stringify(callerDump.slice(0, 240))}`,
              )
            }
            if (deliveredInFrame) {
              const viewBtn = page.locator(
                '[data-testid="port-host-notice-view"]',
              )
              if (await viewBtn.isVisible().catch(() => false)) {
                await viewBtn.click().catch(() => {})
              }
              return
            }
            await page.locator('[data-testid="port-host-notice-view"]').click()
            const waitCallee = Date.now() + 12_000
            while (Date.now() < waitCallee) {
              const seen = await runAppFrame(page)
                .locator('body')
                .innerText()
                .catch(() => '')
              if (seen.includes(state.line)) return
              await page.waitForTimeout(250)
            }
            const seen = await runAppFrame(page)
              .locator('body')
              .innerText()
              .catch(() => '')
            if (!seen.includes(state.line)) {
              throw new Error(
                `create-action-pair-byok: after view, callee missing line ${JSON.stringify(seen.slice(0, 400))}`,
              )
            }
          },
        },
      ]),
    },
  }
}

module.exports = { createActionPairByokFlow }
