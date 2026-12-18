// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const {
  tab,
  waitChatsSurface,
  waitDock,
  foregroundStudio,
  dismissLegalReconsent,
  openCreateCatalog,
} = require('../host.js')
const {
  openCreateFromHome,
  typeCreateComposer,
  openCreateLookPreview,
} = require('../create-expense/index.js')
const {
  assertCreateTabStepLayout,
  openMakeStep,
  openMakeTab,
} = require('../createTabs.js')

assertKeyInBothLocales('studio.action.send')
assertKeyInBothLocales('studio.createPlan.ok')
assertKeyInBothLocales('studio.createPlan.start')
assertKeyInBothLocales('studio.createPlan.autoMakeAsk')
assertKeyInBothLocales('studio.createPlan.autoMakeDecline')
assertKeyInBothLocales('studio.createPlan.autoMakeAccept')
assertKeyInBothLocales('prompts.capabilityGrant.confirm')
assertKeyInBothLocales('chrome.ports.notice.view')

const ICON_HEX = /^#[0-9a-fA-F]{6}$/

/**
 * First version must ship a catalog icon with paint colors (not an empty head).
 * @param {import('playwright').Page} page
 * @param {string} flow
 */
async function assertCatalogIconSet(page, flow) {
  const root = foregroundStudio(page)
  const badge = root.locator('.studio-create-sheet-name-icon').first()
  try {
    await badge.waitFor({ state: 'visible', timeout: 8_000 })
  } catch (err) {
    throw new Error(`${flow}: first version header has no catalog icon\n${err}`)
  }
  const meta = await page.evaluate(
    () => window.__sepzokHostProbe?.studioAppMeta?.() || null,
  )
  if (!meta || !meta.iconId) {
    throw new Error(`${flow}: first version app.icon missing ${JSON.stringify(meta)}`)
  }
  if (!ICON_HEX.test(String(meta.iconColor || ''))) {
    throw new Error(
      `${flow}: first version icon color missing ${JSON.stringify(meta)}`,
    )
  }
  if (!ICON_HEX.test(String(meta.iconBackground || ''))) {
    throw new Error(
      `${flow}: first version icon background missing ${JSON.stringify(meta)}`,
    )
  }
}

const PROVIDE_BRIEF = '记一条，能写下并收下其它应用送来的一句'
const INVOKE_BRIEF = '调用记一条，把这一句送到记一条'

/**
 * @param {import('playwright').Page} page
 */
async function closeCreateDrawer(page) {
  const root = foregroundStudio(page)
  const close = root.locator('[data-testid="create-drawer-close"]')
  if (await close.isVisible().catch(() => false)) {
    await close.click().catch(() => {})
  }
  await root
    .locator(
      '[data-testid="create-plan-drawer"], [data-testid="create-process-drawer"]',
    )
    .first()
    .waitFor({ state: 'hidden', timeout: 5_000 })
    .catch(() => {})
}

/**
 * CREATE_FLOW §7 after first version: preview on stage; process + plan docks
 * openable with readable content. Not light-app business fields.
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
/**
 * @param {import('playwright').Page} page
 */
async function dumpCreateChrome(page) {
  return page.evaluate(() => {
    const hist =
      history.state && typeof history.state === 'object' ? history.state : {}
    const host = document.querySelector(
      '.studio-session-host[data-park-mode="foreground"]',
    )
    const sheet =
      host?.querySelector('.studio-create-sheet') ||
      document.querySelector('.studio-create-sheet')
    const stage = sheet?.querySelector('[data-testid="create-work-stage"]')
    const probe = window.__sepzokHostProbe
    const files = probe?.studioPlanFiles?.() || {}
    const paths = Object.keys(files)
    return {
      view: hist.view ?? null,
      histAppId: hist.appId ?? null,
      appId: sheet?.getAttribute('data-app-id') || null,
      occupancy: stage?.getAttribute('data-occupancy') || null,
      hasUse: (() => {
        const fg = document.querySelector(
          '.studio-session-host[data-park-mode="foreground"]',
        )
        const make = fg?.querySelector('[data-testid="create-open-make"]')
        if (
          make instanceof HTMLElement &&
          make.getAttribute('aria-selected') !== 'true'
        ) {
          make.click()
        }
        return Boolean(document.querySelector('[data-testid="create-open-run"]'))
      })(),
      making: Boolean(
        sheet?.querySelector('[data-testid="create-stage-making"]'),
      ),
      saveStatus:
        sheet
          ?.querySelector('.studio-create-sheet-save-status')
          ?.getAttribute('data-status') || null,
      replay: probe?.createReplayActive?.() === true,
      metaId: probe?.studioAppMeta?.()?.id || null,
      fileCount: paths.length,
      hasIndex: paths.includes('index.html'),
      indexHasEmptyStarter: /data-pocket-empty-starter/.test(
        String(files['index.html'] || ''),
      ),
      hasInvoke: /capability\.invoke/.test(Object.values(files).join('\n')),
      hasConsume: /quickAction\.consume/.test(Object.values(files).join('\n')),
      hosts: Array.from(document.querySelectorAll('.studio-session-host')).map(
        (node) => ({
          park: node.getAttribute('data-park-mode'),
          id: node
            .querySelector('.studio-create-sheet')
            ?.getAttribute('data-app-id'),
          hidden: node.hasAttribute('hidden'),
        }),
      ),
      sheets: Array.from(document.querySelectorAll('.studio-create-sheet')).map(
        (node) => ({
          id: node.getAttribute('data-app-id'),
          occupancy: node
            .querySelector('[data-testid="create-work-stage"]')
            ?.getAttribute('data-occupancy'),
          visible: node instanceof HTMLElement && node.offsetParent !== null,
          hasUse: (() => {
        const fg = document.querySelector(
          '.studio-session-host[data-park-mode="foreground"]',
        )
        const make = fg?.querySelector('[data-testid="create-open-make"]')
        if (
          make instanceof HTMLElement &&
          make.getAttribute('aria-selected') !== 'true'
        ) {
          make.click()
        }
        return Boolean(document.querySelector('[data-testid="create-open-run"]'))
      })(),
        }),
      ),
    }
  })
}

/**
 * Bring the create sheet back if the wait loop (or Escape) left Studio.
 * @param {import('playwright').Page} page
 * @param {string} [appId]
 */
async function ensureCreateStudioForeground(page, appId) {
  const deadline = Date.now() + 20_000
  while (Date.now() < deadline) {
    const ok = await page.evaluate((id) => {
      const host = document.querySelector(
        '.studio-session-host[data-park-mode="foreground"]',
      )
      const sheet = host?.querySelector('.studio-create-sheet')
      if (!sheet) return false
      if (id && sheet.getAttribute('data-app-id') !== id) return false
      return sheet instanceof HTMLElement && sheet.offsetParent !== null
    }, appId || null)
    if (ok) return

    await openCreateCatalog(page).catch(() => {})
    if (appId) {
      const row = page
        .locator(`.library-store:not([inert]) [data-app-id="${appId}"]`)
        .filter({ visible: true })
      if (await row.count()) {
        await row.first().click().catch(() => {})
        await page.waitForTimeout(400)
        continue
      }
    }
    await page.waitForTimeout(250)
  }
  throw new Error(
    `create-action-pair: create studio not in foreground\n${JSON.stringify(await dumpCreateChrome(page))}`,
  )
}

async function assertCreateFirstVersionChrome(page, locale) {
  await ensureCreateStudioForeground(page)
  const root = foregroundStudio(page)
  const pane = root.locator('[data-testid="create-preview-pane"]')
  const deadline = Date.now() + 45_000
  /** @type {string | null} */
  let occupancy = null
  let previewVisible = false
  while (Date.now() < deadline) {
    const fgCount = await root.locator('.studio-create-sheet').count().catch(() => 0)
    if (!fgCount) {
      await ensureCreateStudioForeground(page).catch(() => {})
    }
    occupancy = await root
      .locator('[data-testid="create-work-stage"]')
      .getAttribute('data-occupancy')
      .catch(() => null)
    previewVisible = await pane.isVisible().catch(() => false)
    if (occupancy === 'preview' && previewVisible) {
      break
    }
    await page.waitForTimeout(250)
  }
  if (occupancy === 'plan') {
    throw new Error(
      `create-action-pair: first version still on plan occupancy\n${JSON.stringify(await dumpCreateChrome(page))}`,
    )
  }
  if (occupancy !== 'preview' || !previewVisible) {
    throw new Error(
      `create-action-pair: first version occupancy is "${occupancy}", want preview\n${JSON.stringify(await dumpCreateChrome(page))}`,
    )
  }
  await openCreateLookPreview(page, (key) => hostCopy(locale, key))
  occupancy = await root
    .locator('[data-testid="create-work-stage"]')
    .getAttribute('data-occupancy')
    .catch(() => occupancy)
  if (occupancy === 'plan') {
    throw new Error('create-action-pair: first version still on plan occupancy')
  }
  if (occupancy !== 'preview') {
    throw new Error(
      `create-action-pair: first version occupancy is "${occupancy}", want preview`,
    )
  }
  if (!(await pane.isVisible().catch(() => false))) {
    throw new Error('create-action-pair: preview pane hidden after first version')
  }
  if (await page.locator('[data-testid="create-preview-open-app"]').count()) {
    throw new Error('create-action-pair: foot still duplicates header Use')
  }
  if (await page.locator('[data-testid="create-preview-collapse"]').count()) {
    throw new Error('create-action-pair: collapse control on the work stage')
  }
  await openMakeTab(root)
  const runKey = page.locator('[data-testid="create-open-run"]').first()
  if (!(await runKey.isVisible().catch(() => false))) {
    throw new Error('create-action-pair: bottom Run missing after first version')
  }
  await assertCatalogIconSet(page, 'create-action-pair')
  const frame = page
    .locator(
      '.studio-session-host[data-park-mode="foreground"] iframe.preview-frame',
    )
    .filter({ visible: true })
    .first()
  await frame.waitFor({ state: 'attached', timeout: 15_000 })
  const control = frame
    .contentFrame()
    .locator(
      'textarea, input:not([type="hidden"]), button, [contenteditable="true"]',
    )
    .filter({ visible: true })
  try {
    await control.first().waitFor({ state: 'visible', timeout: 15_000 })
  } catch (err) {
    throw new Error(
      `create-action-pair: preview has no interactive control (stand-in for usable first version)\n${err}`,
    )
  }

  await assertCreateTabStepLayout(root)
  const planDock = root.locator('[data-testid="create-open-plan"]')
  if (!(await planDock.isVisible().catch(() => false))) {
    throw new Error(
      'create-action-pair: plan key missing after first version (fixture has checklist)',
    )
  }

  await closeCreateDrawer(page)
  await dismissLegalReconsent(page)
  // Other Modals dismiss via product backdrop → onCancel (not DOM remove).
  await page.evaluate(() => {
    const backdrops = document.querySelectorAll('.modal-backdrop')
    for (const el of backdrops) {
      if (!(el instanceof HTMLElement)) continue
      const st = getComputedStyle(el)
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) {
        continue
      }
      el.click()
      break
    }
  })
  await page.evaluate(() => {
    const fg = document.querySelector(
      '.studio-session-host[data-park-mode="foreground"]',
    )
    const close = fg?.querySelector(
      '[data-testid="sepzok-companion-close-page"]',
    )
    if (close instanceof HTMLElement) close.click()
  })
  const processPage = root.locator('[data-testid="create-process-page"]')
  try {
    await processPage.waitFor({ state: 'visible', timeout: 8_000 })
  } catch (err) {
    throw new Error(
      `create-action-pair: process dock did not open process page after preview\n${err}`,
    )
  }
  const processBody = processPage.locator('.studio-create-process-floor')
  if (!(await processBody.isVisible().catch(() => false))) {
    throw new Error('create-action-pair: process page body empty')
  }

  await openMakeStep(root, 'plan')
  const planPage = root.locator('[data-testid="create-plan-page"]')
  try {
    await planPage.waitFor({ state: 'visible', timeout: 8_000 })
  } catch (err) {
    throw new Error(
      `create-action-pair: plan dock did not open plan page after preview\n${err}`,
    )
  }
  const planPin = planPage.locator('[data-testid="create-plan-pin"]')
  if (!(await planPin.isVisible().catch(() => false))) {
    throw new Error('create-action-pair: plan page missing create-plan-pin')
  }
  const planLabels = planPage.locator('.studio-create-plan-item-label')
  const labelCount = await planLabels.count()
  if (labelCount < 1) {
    throw new Error('create-action-pair: plan page has no readable checklist items')
  }
  // Let markCreatePlanSeen persist finish so Use / next create are not racing it.
  await page
    .waitForFunction(() => {
      const busy = document.querySelector(
        '.studio-create-sheet-save-status[data-status="saving"]',
      )
      return !busy
    }, null, { timeout: 10_000 })
    .catch(() => {})
  await page.keyboard.press('Escape').catch(() => {})
  await dismissCreateOverlay(page)
  await openMakeTab(root)
  const useReady = page.locator('[data-testid="create-open-run"]').first()
  if (!(await useReady.isVisible().catch(() => false))) {
    throw new Error('create-action-pair: bottom Run hidden after chrome checks')
  }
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
 * @param {import('playwright').Page} page
 */
async function assertCreateBenchEmpty(page) {
  const root = foregroundStudio(page)
  const sheet = root.locator('.studio-create-sheet')
  if (!(await sheet.isVisible().catch(() => false))) {
    throw new Error('create-action-pair: empty create missing sheet')
  }
  const composer = root.locator('.studio-create-sheet-foot textarea').first()
  if (!(await composer.isVisible().catch(() => false))) {
    const closePage = root.locator('[data-testid="sepzok-companion-close-page"]')
    if (await closePage.isVisible().catch(() => false)) {
      await closePage.click()
    }
  }
  if (!(await composer.isVisible().catch(() => false))) {
    throw new Error('create-action-pair: empty create missing composer')
  }
  const planConfirm = root.locator(
    '[data-testid="create-foot-confirm"] [data-testid="create-plan-confirm"]',
  )
  if (await planConfirm.isVisible().catch(() => false)) {
    throw new Error('create-action-pair: empty create already shows plan confirm')
  }
}

const PLAN_META_LABELS = new Set([
  '名称',
  '图标',
  '简介',
  'Name',
  'Icon',
  'Summary',
  'Description',
])

/**
 * Feature checklist rows only — skip meta Name/Icon/Summary and the action
 * scope group (those are not the model checklist).
 * @param {import('playwright').Page} page
 */
async function readFeatureChecklistLabels(page) {
  return page.evaluate(() => {
    const fg = document.querySelector(
      '.studio-session-host[data-park-mode="foreground"]',
    )
    const pageEl = fg?.querySelector('[data-testid="create-plan-page"]')
    if (!pageEl || pageEl.hasAttribute('hidden')) return []
    return [
      ...pageEl.querySelectorAll(
        '.studio-create-plan-group:not([data-group-id="meta"]):not([data-group-id="create-plan-actions"]) .studio-create-plan-item-label',
      ),
    ]
      .map((el) => (el.textContent || '').trim())
      .filter(Boolean)
  })
}

/**
 * After the plan round: assert the auto-make ask on the plan page, decline
 * without remembering, survive a process↔plan dock round-trip without losing
 * checklist rows, then tap Start. Must not skip when making/preview races ahead.
 * @param {import('playwright').Page} page
 * @param {string} locale
 * @returns {Promise<{ sawMakingProcess: boolean }>}
 */
async function confirmCreatePlanAfterReplay(page, locale) {
  const root = foregroundStudio(page)
  let sawMakingProcess = false
  const noteMaking = async () => {
    if (
      await root
        .locator('[data-testid="create-stage-making"]')
        .isVisible()
        .catch(() => false)
    ) {
      sawMakingProcess = true
    }
  }
  const startLabel = hostCopy(locale, 'studio.createPlan.start')
  const declineLabel = hostCopy(locale, 'studio.createPlan.autoMakeDecline')

  // Wait until the host asks whether to auto-start (or we already raced into
  // making/preview — then fail: contract requires the preference ask first).
  await page
    .waitForFunction(() => {
      const fg = document.querySelector(
        '.studio-session-host[data-park-mode="foreground"]',
      )
      const ask = fg?.querySelector('[data-testid="create-plan-auto-make-ask"]')
      if (ask && ask.getClientRects().length > 0) return 'ask'
      const makeTab = fg?.querySelector('[data-testid="create-open-make"]')
      if (
        makeTab instanceof HTMLElement &&
        makeTab.getAttribute('aria-selected') !== 'true'
      ) {
        makeTab.click()
      }
      const openPlan = fg?.querySelector('[data-testid="create-open-plan"]')
      if (openPlan && openPlan.getClientRects().length > 0) {
        const planPage = fg?.querySelector('[data-testid="create-plan-page"]')
        if (!planPage || planPage.hasAttribute('hidden')) return 'plan-dock'
      }
      const files = window.__sepzokHostProbe?.studioPlanFiles?.() || {}
      const task = String(files['plans/1.md'] || '')
      if (task.includes('- [')) return 'plan-doc'
      const transcript = fg?.querySelector('.studio-im-transcript')
      if (transcript?.getAttribute('aria-busy') === 'true') return false
      const making = fg?.querySelector('[data-testid="create-stage-making"]')
      if (making && making.getClientRects().length > 0) return 'making-early'
      const preview = fg?.querySelector(
        '[data-testid="create-preview-pane"]:not([hidden])',
      )
      if (preview) return 'preview-early'
      const confirm = fg?.querySelector(
        '[data-testid="create-foot-confirm"] [data-testid="create-plan-confirm"]',
      )
      if (confirm && confirm.getClientRects().length > 0) return 'confirm-only'
      return false
    }, null, { timeout: 90_000 })
    .then(async (state) => {
      if (state === 'making-early' || state === 'preview-early') {
        throw new Error(
          `create-action-pair: making/preview started before auto-make ask (state=${state})`,
        )
      }
      if (state === 'confirm-only') {
        throw new Error(
          'create-action-pair: usable plan showed Start without auto-make ask',
        )
      }
      if (state === 'plan-dock' || state === 'plan-doc') {
        await openMakeStep(root, 'plan')
      }
    })
    .catch(async (err) => {
      const dump = await page.evaluate(() => {
        const probe = window.__sepzokHostProbe
        const files = probe?.studioPlanFiles?.() || {}
        const fg = document.querySelector(
          '.studio-session-host[data-park-mode="foreground"]',
        )
        const transcript = fg?.querySelector('.studio-im-transcript')
        const ask = fg?.querySelector(
          '[data-testid="create-plan-foot-actions"] [data-testid="create-plan-auto-make-ask"]',
        )
        return {
          replay: probe?.createReplayActive?.() === true,
          planPaths: Object.keys(files),
          taskHead: String(files['plans/1.md'] || '').slice(0, 400),
          ask: (ask?.textContent || '').trim().slice(0, 120),
          meta: probe?.studioAppMeta?.() || null,
          failures: (probe?.studioToolFailures?.() || []).slice(0, 6),
          busy: transcript?.getAttribute('aria-busy') || null,
          userTurns: [...(transcript?.querySelectorAll('.studio-im-turn') || [])]
            .slice(0, 6)
            .map((node) => (node.textContent || '').slice(0, 80)),
        }
      })
      throw new Error(
        `create-action-pair: plan auto-make ask not ready\n${JSON.stringify(dump, null, 2)}\n${err}`,
      )
    })

  const planPage = root.locator('[data-testid="create-plan-page"]')
  await planPage.waitFor({ state: 'visible', timeout: 8_000 }).catch(async (err) => {
    throw new Error(`create-action-pair: plan page not visible before confirm\n${err}`)
  })

  await page
    .waitForFunction(() => {
      const fg = document.querySelector(
        '.studio-session-host[data-park-mode="foreground"]',
      )
      const pageEl = fg?.querySelector('[data-testid="create-plan-page"]')
      if (!pageEl || pageEl.hasAttribute('hidden')) return false
      const labels = [
        ...pageEl.querySelectorAll(
          '.studio-create-plan-group:not([data-group-id="meta"]):not([data-group-id="create-plan-actions"]) .studio-create-plan-item-label',
        ),
      ]
        .map((el) => (el.textContent || '').trim())
        .filter(Boolean)
      return labels.length >= 2
    }, null, { timeout: 15_000 })
    .catch(async (err) => {
      const all = await readFeatureChecklistLabels(page)
      const meta = await page.evaluate(
        () => window.__sepzokHostProbe?.studioAppMeta?.() || null,
      )
      throw new Error(
        `create-action-pair: plan page needs ≥2 feature checklist labels\ngot=${JSON.stringify(all)} meta=${JSON.stringify(meta)}\n${err}`,
      )
    })

  const labelsBefore = await readFeatureChecklistLabels(page)
  if (labelsBefore.length < 2) {
    throw new Error(
      `create-action-pair: checklist too thin before dock round-trip\n${JSON.stringify(labelsBefore)}`,
    )
  }

  const ask = root.locator('[data-testid="create-plan-auto-make-ask"]')
  const decline = root.locator('[data-testid="create-plan-auto-make-decline"]')
  const opener = root.locator('[data-testid="create-foot-confirm-open"]')
  if (
    (await opener.isVisible().catch(() => false)) &&
    !(await ask.isVisible().catch(() => false))
  ) {
    await opener.click()
  }
  const btn = root.locator(
    '[data-testid="create-foot-confirm"] [data-testid="create-plan-confirm"]',
  )
  await ask.waitFor({ state: 'visible', timeout: 5_000 }).catch(async (err) => {
    throw new Error(`create-action-pair: auto-make ask missing on plan page\n${err}`)
  })
  // Decline without remembering so the dock round-trip is not racing auto-start.
  const remember = ask.locator('input[type="checkbox"]')
  if (await remember.isChecked().catch(() => false)) {
    await remember.click()
  }
  const declineText = (await decline.innerText()).trim()
  if (declineText !== declineLabel) {
    throw new Error(
      `create-action-pair: decline is "${declineText}", want "${declineLabel}"`,
    )
  }
  await decline.click()
  await page
    .waitForFunction(
      (wantStart) => {
        const fg = document.querySelector(
          '.studio-session-host[data-park-mode="foreground"]',
        )
        const el = fg?.querySelector(
          '[data-testid="create-foot-confirm"] [data-testid="create-plan-confirm"]',
        )
        return (el?.textContent || '').trim() === wantStart
      },
      startLabel,
      { timeout: 5_000 },
    )
    .catch(async (err) => {
      const after = (await btn.innerText().catch(() => '')).trim()
      throw new Error(
        `create-action-pair: after decline, start should be "${startLabel}", got "${after}"\n${err}`,
      )
    })

  // Countdown cancel can leave a transient modal. Clear legal via product
  // later button first; avoid Escape (can resume a paused ask early).
  await dismissLegalReconsent(page)
  await page.evaluate(() => {
    const fg = document.querySelector(
      '.studio-session-host[data-park-mode="foreground"]',
    )
    const btn = fg?.querySelector(
      '[data-testid="sepzok-companion-close-page"]',
    )
    if (btn instanceof HTMLElement) btn.click()
  })
  await root
    .locator('[data-testid="create-process-page"]')
    .waitFor({ state: 'visible', timeout: 8_000 })
    .catch(async (err) => {
      throw new Error(`create-action-pair: process page did not open\n${err}`)
    })
  await openMakeStep(root, 'plan')
  await planPage.waitFor({ state: 'visible', timeout: 8_000 })
  const labelsAfter = await readFeatureChecklistLabels(page)
  const trimmedBefore = [...labelsBefore].sort()
  const trimmedAfter = [...labelsAfter].sort()
  if (trimmedAfter.length < 2 || trimmedBefore.join('\0') !== trimmedAfter.join('\0')) {
    const dump = await page.evaluate(() => {
      const probe = window.__sepzokHostProbe
      const files = probe?.studioPlanFiles?.() || {}
      return {
        taskHead: String(files['plans/1.md'] || '').slice(0, 600),
        meta: probe?.studioAppMeta?.() || null,
      }
    })
    throw new Error(
      `create-action-pair: checklist lost after process↔plan switch\nbefore=${JSON.stringify(trimmedBefore)}\nafter=${JSON.stringify(trimmedAfter)}\n${JSON.stringify(dump)}`,
    )
  }

  if (!(await btn.isEnabled())) {
    await page.waitForFunction(() => {
      const fg = document.querySelector(
        '.studio-session-host[data-park-mode="foreground"]',
      )
      const el = fg?.querySelector(
        '[data-testid="create-foot-confirm"] [data-testid="create-plan-confirm"]',
      )
      return el instanceof HTMLButtonElement ? !el.disabled : false
    }, null, { timeout: 20_000 })
  }
  await page.evaluate(() => {
    const fg = document.querySelector(
      '.studio-session-host[data-park-mode="foreground"]',
    )
    const el = fg?.querySelector(
      '[data-testid="create-foot-confirm"] [data-testid="create-plan-confirm"]',
    )
    if (el instanceof HTMLElement) el.click()
  })
  const preview = root.locator('[data-testid="create-preview-pane"]:not([hidden])')
  const makeDeadline = Date.now() + 30_000
  while (Date.now() < makeDeadline) {
    await noteMaking()
    if (sawMakingProcess) break
    if (await preview.isVisible().catch(() => false)) break
    const files = await page.evaluate(
      () => window.__sepzokHostProbe?.studioPlanFiles?.() || {},
    )
    if (/quickAction\.consume|capability\.invoke/.test(Object.values(files).join('\n'))) {
      break
    }
    await page.waitForTimeout(100)
  }
  return { sawMakingProcess }
}

/**
 * @param {import('playwright').Page} page
 * @param {string} [appId]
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
 * @returns {Promise<{ files: Record<string, string>, appId: string | null, meta: unknown, sawMakingProcess: boolean }>}
 */
async function waitReplayPreview(page, needle) {
  const deadline = Date.now() + 90_000
  const startSheet = foregroundStudio(page)
    .locator('.studio-create-sheet')
    .or(page.locator('.studio-create-sheet').last())
  await startSheet.first().waitFor({ state: 'attached', timeout: 15_000 })
  const appId = await startSheet.first().getAttribute('data-app-id')
  const sheet = pinnedCreateSheet(page, appId)
  let sawMakingProcess = false
  while (Date.now() < deadline) {
    const occupancy = await sheet
      .locator('[data-testid="create-work-stage"]')
      .getAttribute('data-occupancy', { timeout: 2_000 })
      .catch(() => null)
    if (occupancy === 'plan') {
      throw new Error('create-action-pair: plan occupied the work stage')
    }
    if (occupancy === 'process') {
      const making = sheet.locator('[data-testid="create-stage-making"]')
      if (await making.isVisible().catch(() => false)) {
        sawMakingProcess = true
      }
    }
    // Do not Escape here — a backdrop during making can peel Studio off the
    // history stack and leave the sheet parked/hidden before Use is clickable.
    await dismissLegalReconsent(page)
    const fgAlive = await foregroundStudio(page)
      .locator('.studio-create-sheet')
      .count()
      .catch(() => 0)
    if (!fgAlive && appId) {
      await ensureCreateStudioForeground(page, appId).catch(() => {})
    }
    const files = await page.evaluate(
      () => window.__sepzokHostProbe?.studioPlanFiles?.() || {},
    )
    const meta = await page.evaluate(
      () => window.__sepzokHostProbe?.studioAppMeta?.() || null,
    )
    const blob = Object.values(files).join('\n')
    const pane = sheet.locator('[data-testid="create-preview-pane"]')
    const previewUp =
      occupancy === 'preview' && (await pane.count().catch(() => 0)) > 0
    let iframeBlob = ''
    if (previewUp) {
      iframeBlob = await sheet
        .locator('iframe.preview-frame')
        .evaluateAll((nodes) =>
          nodes
            .map((node) => {
              if (!(node instanceof HTMLIFrameElement)) return ''
              const srcdoc = 'srcdoc' in node ? String(node.srcdoc || '') : ''
              let inner = ''
              try {
                inner = node.contentDocument?.documentElement?.outerHTML || ''
              } catch {
                inner = ''
              }
              return `${srcdoc}\n${inner}`
            })
            .join('\n'),
        )
        .catch(() => '')
    }
    const haystack = `${blob}\n${iframeBlob}`
    const filesOk = needle.test(haystack)
    const probeBound = !appId || !meta?.id || meta.id === appId
    const metaOk = needle.test('quickAction.consume')
      ? Boolean(meta?.quickActionIds?.includes('write')) ||
        /quickAction\.consume/.test(iframeBlob)
      : Boolean(
          meta?.requestedConnectionIds?.some((id) =>
            /^light:/.test(String(id || '')),
          ),
        ) || /capability\.invoke/.test(iframeBlob)
    // Files + meta are enough to know the fixture wrote — still wait briefly
    // for occupancy to flip so Use / preview chrome are available.
    if (filesOk && metaOk && probeBound) {
      if (occupancy === 'preview' || previewUp) {
        return { files, appId, meta, sawMakingProcess }
      }
      // Allow return after files land even if occupancy lags; callers that need
      // preview chrome wait separately. Prefer preview when already flipped.
      const lagDeadline = Date.now() + 8_000
      while (Date.now() < lagDeadline) {
        const nextOcc = await sheet
          .locator('[data-testid="create-work-stage"]')
          .getAttribute('data-occupancy', { timeout: 2_000 })
          .catch(() => null)
        if (nextOcc === 'preview') {
          return { files, appId, meta, sawMakingProcess }
        }
        await page.waitForTimeout(200)
      }
      return { files, appId, meta, sawMakingProcess }
    }
    await page.waitForTimeout(250)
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
      replay: probe?.createReplayActive?.() === true,
      hasConsume: /quickAction\.consume/.test(blob),
      hasInvoke: /capability\.invoke/.test(blob),
      meta: probe?.studioAppMeta?.() || null,
      blob: blob.slice(0, 800),
      failures: (probe?.studioToolFailures?.() || []).slice(0, 6),
    }
  })
  throw new Error(
    `create-action-pair: no preview matching ${needle}\n${JSON.stringify(dump)}`,
  )
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 * @param {string} [appId]
 */
async function clickUse(page, locale, appId) {
  await ensureCreateStudioForeground(page, appId)
  await closeCreateDrawer(page)
  try {
    await page.waitForFunction(
      (id) => {
        const nodes = Array.from(
          document.querySelectorAll('.studio-create-sheet'),
        )
        const sheet = id
          ? nodes.find((n) => n.getAttribute('data-app-id') === id)
          : nodes.find(
              (n) => n instanceof HTMLElement && n.offsetParent !== null,
            )
        if (!sheet) return false
        void sheet
        const fg = document.querySelector(
          '.studio-session-host[data-park-mode="foreground"]',
        )
        const make = fg?.querySelector('[data-testid="create-open-make"]')
        if (
          make instanceof HTMLElement &&
          make.getAttribute('aria-selected') !== 'true'
        ) {
          make.click()
        }
        const btn = document.querySelector('[data-testid="create-open-run"]')
        return btn instanceof HTMLElement && !btn.disabled
      },
      appId || null,
      { timeout: 45_000 },
    )
  } catch (err) {
    throw new Error(
      `create-action-pair: Run never ready for ${appId || 'foreground'}\n${JSON.stringify(await dumpCreateChrome(page))}\n${err}`,
    )
  }
  await page.evaluate((id) => {
    const nodes = Array.from(document.querySelectorAll('.studio-create-sheet'))
    const sheet = id
      ? nodes.find((n) => n.getAttribute('data-app-id') === id)
      : nodes.find((n) => n instanceof HTMLElement && n.offsetParent !== null)
    void sheet
    const fg = document.querySelector(
      '.studio-session-host[data-park-mode="foreground"]',
    )
    const make = fg?.querySelector('[data-testid="create-open-make"]')
    if (
      make instanceof HTMLElement &&
      make.getAttribute('aria-selected') !== 'true'
    ) {
      make.click()
    }
    const btn = document.querySelector('[data-testid="create-open-run"]')
    if (btn instanceof HTMLElement) btn.click()
  }, appId || null)
  const sheetGone = Date.now() + 20_000
  while (Date.now() < sheetGone) {
    const open = await page.evaluate((id) => {
      const nodes = Array.from(
        document.querySelectorAll('.studio-create-sheet'),
      )
      const sheet = id
        ? nodes.find((n) => n.getAttribute('data-app-id') === id)
        : nodes.find(
            (n) => n instanceof HTMLElement && n.offsetParent !== null,
          )
      return Boolean(
        sheet instanceof HTMLElement && sheet.offsetParent !== null,
      )
    }, appId || null)
    if (!open) break
    await page.waitForTimeout(200)
  }
  try {
    await waitDock(page, locale)
  } catch (err) {
    const dump = await page.evaluate(() => {
      const hist =
        history.state && typeof history.state === 'object' ? history.state : {}
      return {
        view: hist.view ?? null,
        appId: hist.appId ?? null,
        chatsList: Boolean(
          document.querySelector(
            '.library-store:not([inert]) [data-guide-target="new-chat"], [data-guide-target="chat-page-chats"]',
          ),
        ),
      }
    })
    if (dump.view === 'home' || dump.view === 'run' || dump.view === 'scene') {
      return
    }
    throw new Error(
      `create-action-pair: dock missing after Use\n${JSON.stringify(dump)}\n${err}`,
    )
  }
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 * @param {string} [notAppId]
 */
async function openNewCreate(page, locale, notAppId) {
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
 */
function attachLlmHopCounter(page) {
  const hops = { byok: 0, official: 0 }
  const onReq = (req) => {
    const url = req.url()
    if (/\/v1\/llm(?:\?|$)/.test(url)) hops.official += 1
    if (/chat\/completions/.test(url) && !/\/v1\/llm/.test(url)) hops.byok += 1
  }
  page.on('request', onReq)
  return {
    hops,
    stop() {
      page.off('request', onReq)
    },
  }
}

/**
 * @param {{ byok: number, official: number }} hops
 * @param {string} label
 */
function assertNoLiveLlm(hops, label) {
  if (hops.byok > 0 || hops.official > 0) {
    throw new Error(
      `create-action-pair: ${label} hit live LLM hops=${JSON.stringify(hops)}`,
    )
  }
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
function createActionPairFlow(locale) {
  const send = hostCopy(locale, 'studio.action.send')
  return {
    id: `create-action-pair-${locale}`,
    flowId: 'create-action-pair',
    title: locale === 'en' ? 'Replay create caller and callee' : '回放做出调用一对',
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
      await openCreateFromHome(page, locale, ctx, {
        'pocket-create-replay': 'action-provide-v1',
      })
      return { line: `下午三点开会 ${Date.now()}` }
    },
    steps: {
      provide: defineActions([
        {
          actionId: 'make-provide',
          type: 'custom',
          title: locale === 'en' ? 'Make the notes app' : '做出记一条',
          run: async (page, _session, state) => {
            const counter = attachLlmHopCounter(page)
            try {
              await typeCreateComposer(page, PROVIDE_BRIEF)
              await foregroundStudio(page)
                .locator('.studio-create-sheet-foot .studio-composer-send')
                .click()
              const making = foregroundStudio(page).locator(
                '[data-testid="create-stage-making"]',
              )
              let earlyMakingSeen = false
              // Capture process-on-stage early — replay can finish before the next poll.
              await openMakeTab(foregroundStudio(page))
              await making
                .or(
                  foregroundStudio(page).locator(
                    '[data-testid="create-preview-pane"]:not([hidden])',
                  ),
                )
                .or(
                  foregroundStudio(page).locator(
                    '[data-testid="create-open-plan"]',
                  ),
                )
                .first()
                .waitFor({ state: 'visible', timeout: 60_000 })
              if (await making.isVisible().catch(() => false)) {
                earlyMakingSeen = true
              }
              const stage = foregroundStudio(page).locator(
                '[data-testid="create-work-stage"]',
              )
              if (await stage.count()) {
                const earlyOccupancy = await stage.getAttribute('data-occupancy')
                if (earlyOccupancy === 'plan') {
                  throw new Error('create-action-pair: sending opened a plan page')
                }
              }
              await confirmCreatePlanAfterReplay(page, locale).then((r) => {
                if (r.sawMakingProcess) earlyMakingSeen = true
              })
              const earlyMaking =
                earlyMakingSeen ||
                (await making.isVisible().catch(() => false))
              const { files, appId, sawMakingProcess } = await waitReplayPreview(
                page,
                /quickAction\.consume/,
              )
              // Making stage only mounts when page=process && executing; plan
              // confirm switches there. Preview alone also satisfies first version.
              if (
                !earlyMaking &&
                !sawMakingProcess &&
                !(await foregroundStudio(page)
                  .locator('[data-testid="create-preview-pane"]:not([hidden])')
                  .isVisible()
                  .catch(() => false))
              ) {
                throw new Error(
                  'create-action-pair: making never showed process on the main stage (CREATE_FLOW §7)',
                )
              }
              assertNoLiveLlm(counter.hops, 'provide')
              if (!/quickAction\.consume/.test(Object.values(files).join('\n'))) {
                throw new Error('create-action-pair: provide files missing consume')
              }
              await assertCreateFirstVersionChrome(page, locale)
              state.provideId =
                appId ||
                (await page.locator('.studio-create-sheet').last().getAttribute('data-app-id'))
              if (!state.provideId) {
                throw new Error('create-action-pair: missing provide app id')
              }
              await clickUse(page, locale, state.provideId)
            } finally {
              counter.stop()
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
            const switched = await page.evaluate((provideId) => {
              return window.__sepzokHostProbe.installCreateReplay(
                'action-invoke-v1',
                { provideConnectionId: `light:${provideId}` },
              )
            }, state.provideId)
            if (!switched || switched.ok !== true) {
              throw new Error(
                `create-action-pair: install invoke replay failed ${JSON.stringify(switched)}`,
              )
            }
            await openNewCreate(page, locale, state.provideId)
            await page.waitForFunction(
              () => window.__sepzokHostProbe?.createReplayActive?.() === true,
              null,
              { timeout: 20_000 },
            )
            const counter = attachLlmHopCounter(page)
            try {
              await typeCreateComposer(page, INVOKE_BRIEF)
              await foregroundStudio(page)
                .locator('.studio-create-sheet-foot .studio-composer-send')
                .click()
              await openMakeTab(foregroundStudio(page))
              await foregroundStudio(page)
                .locator(
                  '[data-testid="create-stage-making"], [data-testid="create-preview-pane"]:not([hidden]), [data-testid="create-open-plan"]',
                )
                .first()
                .waitFor({ state: 'visible', timeout: 60_000 })
              await confirmCreatePlanAfterReplay(page, locale)
              const { files, appId } = await waitReplayPreview(
                page,
                /capability\.invoke/,
              )
              assertNoLiveLlm(counter.hops, 'invoke')
              const blob = Object.values(files).join('\n')
              if (!/capability\.invoke/.test(blob)) {
                throw new Error('create-action-pair: invoke files missing capability.invoke')
              }
              if (blob.includes('light:e2e-action-provide')) {
                throw new Error('create-action-pair: invoke files still have sentinel id')
              }
              if (!blob.includes(`light:${state.provideId}`)) {
                throw new Error(
                  `create-action-pair: invoke files missing light:${state.provideId}`,
                )
              }
              await assertCreateFirstVersionChrome(page, locale)
              state.invokeId =
                appId ||
                (await page
                  .locator('.studio-create-sheet')
                  .last()
                  .getAttribute('data-app-id'))
              if (!state.invokeId) {
                throw new Error('create-action-pair: missing invoke app id')
              }
              await clickUse(page, locale, state.invokeId)
            } finally {
              counter.stop()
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
            await dismissCreateOverlay(page)
            const opened = await page.evaluate((appId) => {
              return window.__sepzokHostProbe.openApp(appId)
            }, state.invokeId)
            if (!opened || opened.ok !== true) {
              throw new Error(
                `create-action-pair: openApp failed ${JSON.stringify(opened)}`,
              )
            }
            const allow = hostCopy(locale, 'prompts.capabilityGrant.confirm')
            const btn = page
              .getByRole('button', { name: allow, exact: true })
              .filter({ visible: true })
            try {
              await btn.first().waitFor({ state: 'visible', timeout: 12_000 })
              const dialog = page.getByRole('dialog').filter({ visible: true })
              const body =
                (await dialog.first().innerText().catch(() => '')) || ''
              if (/密码|密钥|password|api key/i.test(body)) {
                throw new Error('create-action-pair: grant mentions secrets')
              }
              await btn.first().click()
              await page
                .getByRole('dialog')
                .filter({ visible: true })
                .first()
                .waitFor({ state: 'hidden', timeout: 10_000 })
                .catch(() => {})
            } catch {
              // Already granted — stay on the caller run frame.
            }
            const frameDeadline = Date.now() + 30_000
            let frame = runAppFrame(page)
            let field = frame.locator('#text').filter({ visible: true })
            while (Date.now() < frameDeadline) {
              const bootBusy = await page
                .locator(
                  '.runner-shell:not(.runner-shell-home)[aria-busy="true"]',
                )
                .filter({ visible: true })
                .count()
                .catch(() => 0)
              const histOk = await page.evaluate((appId) => {
                const hist =
                  history.state && typeof history.state === 'object'
                    ? history.state
                    : {}
                return hist.view === 'run' && hist.appId === appId
              }, state.invokeId)
              if (histOk && bootBusy === 0) {
                try {
                  await field.waitFor({ state: 'visible', timeout: 2_500 })
                  break
                } catch {
                  /* iframe may still be mounting */
                }
              }
              await page.waitForTimeout(250)
              frame = runAppFrame(page)
              field = frame.locator('#text').filter({ visible: true })
            }
            try {
              await field.waitFor({ state: 'visible', timeout: 5_000 })
            } catch (err) {
              const dump = await page.evaluate((appId) => {
                const shells = [
                  ...document.querySelectorAll(
                    '.runner-shell:not(.runner-shell-home)',
                  ),
                ].map((el) => ({
                  appId: el.getAttribute('data-app-id'),
                  className: el.className,
                  ariaBusy: el.getAttribute('aria-busy'),
                  iframe: el.querySelectorAll('iframe.runner-frame').length,
                  text: (el.textContent || '').slice(0, 80),
                  hiddenPane: Boolean(el.closest('[aria-hidden="true"]')),
                }))
                const hist =
                  history.state && typeof history.state === 'object'
                    ? history.state
                    : {}
                return {
                  shells,
                  histView: hist.view || null,
                  histAppId: hist.appId || null,
                  wantAppId: appId,
                }
              }, state.invokeId)
              throw new Error(
                `create-action-pair: caller #text missing ${JSON.stringify(dump)}\n${err}`,
              )
            }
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
                `create-action-pair: caller field still ${JSON.stringify(typed)} dump=${JSON.stringify(dump.slice(0, 300))}`,
              )
            }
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
                `create-action-pair: no send control ${JSON.stringify(labels)}\n${err}`,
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
            const noticeWait = Date.now() + 25_000
            /** @type {string[]} */
            const issues = []
            let sawNotice = false
            while (Date.now() < noticeWait) {
              const grantBtn = page
                .getByRole('button', { name: allow, exact: true })
                .filter({ visible: true })
              if ((await grantBtn.count()) > 0) {
                await grantBtn.first().click().catch(() => {})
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
                if (
                  activeBefore &&
                  activeAfter &&
                  activeAfter !== activeBefore &&
                  activeAfter === state.provideId
                ) {
                  issues.push(
                    `invoke jumped to callee ${activeAfter} without view`,
                  )
                }
                const callerStill = await runAppFrame(page)
                  .locator('#btn-send, #text')
                  .first()
                  .isVisible()
                  .catch(() => false)
                if (!callerStill) {
                  issues.push('caller run frame gone after invoke')
                }
                break
              }
              await page.waitForTimeout(250)
            }
            if (!sawNotice) {
              issues.push('no port-host-notice after invoke')
            }
            if (issues.length) {
              const callerDump = await runAppFrame(page)
                .locator('body')
                .innerText()
                .catch(() => '')
              const hostDump = await page.evaluate(() => {
                const dialogs = [...document.querySelectorAll('[role="dialog"]')]
                  .filter((el) => {
                    const style = window.getComputedStyle(el)
                    return style.display !== 'none' && style.visibility !== 'hidden'
                  })
                  .map((el) => (el.textContent || '').slice(0, 160))
                const notice = document.querySelector(
                  '[data-testid="port-host-notice"]',
                )
                return {
                  dialogs,
                  noticeText: notice
                    ? (notice.textContent || '').slice(0, 120)
                    : null,
                }
              })
              throw new Error(
                `create-action-pair: ${issues.join('; ')} caller=${JSON.stringify(callerDump.slice(0, 240))} host=${JSON.stringify(hostDump)}`,
              )
            }
            await page
              .locator('[data-testid="port-host-notice-view"]')
              .click()
            const waitCallee = Date.now() + 12_000
            let switched = false
            while (Date.now() < waitCallee) {
              const histOk = await page.evaluate((appId) => {
                const hist =
                  history.state && typeof history.state === 'object'
                    ? history.state
                    : {}
                return hist.view === 'run' && hist.appId === appId
              }, state.provideId)
              if (histOk) {
                switched = true
                break
              }
              await page.waitForTimeout(250)
            }
            if (!switched) {
              const dump = await page.evaluate((ids) => {
                const hist =
                  history.state && typeof history.state === 'object'
                    ? history.state
                    : {}
                const sheet = document.querySelector(
                  '.runner-shell:not(.runner-shell-home) [data-app-id]',
                )
                const notice = document.querySelector(
                  '[data-testid="port-host-notice"]',
                )
                return {
                  histView: hist.view || null,
                  histAppId: hist.appId || null,
                  activeId: sheet?.getAttribute('data-app-id') || null,
                  provideId: ids.provideId,
                  invokeId: ids.invokeId,
                  noticeText: notice
                    ? (notice.textContent || '').slice(0, 80)
                    : null,
                }
              }, { provideId: state.provideId, invokeId: state.invokeId })
              throw new Error(
                `create-action-pair: after view, hist.appId !== provideId ${JSON.stringify(dump)}`,
              )
            }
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
              const dump = await page.evaluate(() => {
                const hist =
                  history.state && typeof history.state === 'object'
                    ? history.state
                    : {}
                return {
                  histView: hist.view || null,
                  histAppId: hist.appId || null,
                }
              })
              throw new Error(
                `create-action-pair: after view, callee missing line ${JSON.stringify(seen.slice(0, 400))} hist=${JSON.stringify(dump)}`,
              )
            }
          },
        },
      ]),
    },
  }
}

module.exports = { createActionPairFlow, assertCatalogIconSet }
