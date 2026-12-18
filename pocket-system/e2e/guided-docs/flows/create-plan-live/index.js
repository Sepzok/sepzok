// @ts-check
const { assertKeyInBothLocales, hostCopy } = require('../../hostCopy.js')
const { clickBracket } = require('../_util.js')
const {
  acceptLegalReconsent,
  gotoHost,
  foregroundStudio,
  waitChatsSurface,
  tab,
  waitDock,
} = require('../host.js')
const { BRIEF_PROMPT, waitCreatePlanPin } = require('../create-expense/index.js')
const {
  ensureCreateFootConfirmOpen,
  createFootConfirmAction,
} = require('../createFootConfirm.js')

assertKeyInBothLocales('settings.online.legal.reconsentConfirm')
assertKeyInBothLocales('studio.composer.keyboard')
assertKeyInBothLocales('studio.createIm.execute')

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 * @param {{ origin: string }} ctx
 */
async function prepareLiveCreate(page, locale, ctx) {
  await gotoHost(page, ctx.origin, { locale, auth: 'live' })
  await waitDock(page, locale)
  await acceptLegalReconsent(page, locale)
  page.on('request', (req) => {
    const url = req.url()
    if (/\/v1\/llm|chat\/completions/.test(url)) {
      console.log('create-plan-live request', req.method(), url.slice(0, 160))
    }
  })
  page.on('response', (res) => {
    const url = res.url()
    if (/\/v1\/llm|chat\/completions/.test(url)) {
      console.log('create-plan-live response', res.status(), url.slice(0, 160))
    }
  })
  const replay = await page.evaluate(() =>
    Boolean(window.__sepzokHostProbe?.createReplayActive?.()),
  )
  if (replay) {
    throw new Error('create-plan-live: replay plugin is on; this flow needs a real model')
  }
  await page.waitForFunction(
    () => {
      const exported = window.__sepzokHostProbe?.exportSession?.()
      const token = String(exported?.sessionToken || '')
      return token.split('.').length === 3
    },
    null,
    { timeout: 90_000 },
  )
  await tab(page, 'create').click()
  await waitChatsSurface(page)
  // Catalog hydrate remounts the compose button while a live session streams
  // apps in. Playwright's stability wait then never lands. Click the live node.
  await page.waitForFunction(() => {
    const el = document.querySelector(
      '.library-store:not([inert]) [data-guide-target="new-chat"]',
    )
    return (
      el instanceof HTMLButtonElement &&
      !el.disabled &&
      el.getClientRects().length > 0
    )
  }, null, { timeout: 15_000 })
  const opened = await page.evaluate(() => {
    const el = document.querySelector(
      '.library-store:not([inert]) [data-guide-target="new-chat"]',
    )
    if (!(el instanceof HTMLButtonElement) || el.disabled) return false
    el.click()
    return true
  })
  if (!opened) throw new Error('create-plan-live: new chat click failed')
  await page.locator('.studio-create-sheet').waitFor({ state: 'visible', timeout: 30_000 })
  await acceptLegalReconsent(page, locale)
  await continueQuotaIfNeeded(page, locale)
  await fillLiveComposer(page, locale, BRIEF_PROMPT)
}

/**
 * Live session may open the hold-to-talk field. Switch to keyboard and fill.
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 * @param {string} text
 */
async function fillLiveComposer(page, locale, text) {
  const root = foregroundStudio(page)
  const keyboard = hostCopy(locale, 'studio.composer.keyboard')
  const toggle = root.locator(
    '.studio-create-sheet-foot .voice-first-composer-toggle',
  )
  const box = root.locator('.studio-create-sheet-foot textarea').first()
  if (!(await box.isVisible().catch(() => false))) {
    if (await toggle.count()) {
      const label = (await toggle.first().getAttribute('aria-label')) || ''
      if (label === keyboard || /键盘|Keyboard/i.test(label)) {
        await toggle.first().click({ force: true })
      }
    }
  }
  try {
    await box.waitFor({ state: 'visible', timeout: 12_000 })
  } catch (err) {
    const dump = await dumpLiveCreate(page)
    throw new Error(
      `create-plan-live: no composer textarea\n${JSON.stringify(dump, null, 2)}\n${err}`,
    )
  }
  await box.click({ timeout: 8_000 })
  await box.fill('')
  await box.pressSequentially(text, { delay: 12, timeout: 30_000 })
  const after = await box.inputValue()
  if (after !== text) {
    throw new Error(`create-plan-live: composer has "${after}", want "${text}"`)
  }
}

async function readPlanFiles(page) {
  return page.evaluate(() => window.__sepzokHostProbe?.studioPlanFiles?.() || {})
}

async function dumpLiveCreate(page) {
  return page.evaluate(() => {
    const files = window.__sepzokHostProbe?.studioPlanFiles?.() || {}
    const failures = window.__sepzokHostProbe?.studioToolFailures?.() || []
    const task = String(files['plans/1.md'] || '')
    const dialogs = [...document.querySelectorAll('[role="dialog"]')].map((el) => ({
      label: String(el.getAttribute('aria-label') || ''),
      title: String(el.querySelector('h2')?.textContent || '').trim(),
    }))
    const resources = performance
      .getEntriesByType('resource')
      .map((row) => String(row.name || ''))
      .filter((name) => /\/v1\/llm|chat\/completions/.test(name))
      .slice(-6)
    return {
      replay: Boolean(window.__sepzokHostProbe?.createReplayActive?.()),
      jwt: String(window.__sepzokHostProbe?.exportSession?.()?.sessionToken || '').split('.').length === 3,
      fileKeys: Object.keys(files),
      taskHead: task.slice(0, 800),
      indexHead: String(files['index.html'] || '').slice(0, 500),
      specHead: String(files['plan.md'] || '').slice(0, 500),
      checks: task.split(/\n/).filter((line) => /- \[[ xX]\]/.test(line)).length,
      failures: failures.slice(-8),
      busy: document.querySelector('.studio-im-transcript')?.getAttribute('aria-busy') || null,
      hud: (
        document.querySelector('.studio-hud')?.textContent ||
        document.querySelector('[data-testid="studio-hud"]')?.textContent ||
        ''
      )
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 240),
      legalLead: Boolean(document.querySelector('[data-testid="legal-prompt"]')),
      dialogs,
      llmResources: resources,
      composer: {
        textarea: Boolean(
          document.querySelector(
            '.studio-session-host[data-park-mode="foreground"] .studio-create-sheet-foot textarea',
          ),
        ),
        toggle: String(
          document
            .querySelector(
              '.studio-session-host[data-park-mode="foreground"] .studio-create-sheet-foot .voice-first-composer-toggle',
            )
            ?.getAttribute('aria-label') || '',
        ),
        park: String(
          document
            .querySelector('.studio-session-host')
            ?.getAttribute('data-park-mode') || '',
        ),
      },
      ask: (
        document.querySelector('.studio-ask-hud')?.textContent || ''
      ).replace(/\s+/g, ' ').trim().slice(0, 400),
      pin: (
        document.querySelector('[data-testid="create-plan-pin"]')?.textContent || ''
      )
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 400),
      transcript: [...document.querySelectorAll('.bubble .bubble-body')]
        .map((el) => (el.textContent || '').trim())
        .filter(Boolean)
        .slice(-8),
    }
  })
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function continueQuotaIfNeeded(_page, _locale) {
  // Post-send quota modal removed; low balance no longer needs a confirm click.
  return false
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function waitIdleConfirm(page) {
  try {
    await waitCreatePlanPin(page)
  } catch {
    return false
  }
  const root = foregroundStudio(page)
  const opener = root.locator('[data-testid="create-foot-confirm-open"]')
  if (!(await opener.isVisible().catch(() => false))) {
    return false
  }
  await ensureCreateFootConfirmOpen(page)
  const accept = createFootConfirmAction(page, 'create-plan-auto-make-accept')
  const el = createFootConfirmAction(page, 'create-plan-confirm')
  if (
    !(await accept.isVisible().catch(() => false)) &&
    !(await el.isVisible().catch(() => false))
  ) {
    return false
  }
  await page.waitForFunction(
    () => {
      const transcript = document.querySelector(
        '.studio-session-host[data-park-mode="foreground"] .studio-im-transcript',
      )
      if (transcript?.getAttribute('aria-busy') === 'true') return false
      const acceptBtn = document.querySelector(
        '[data-testid="create-foot-confirm-panel"] [data-testid="create-plan-auto-make-accept"]',
      )
      const btn = document.querySelector(
        '[data-testid="create-foot-confirm"] [data-testid="create-plan-confirm"]',
      )
      return (
        (acceptBtn instanceof HTMLButtonElement && !acceptBtn.disabled) ||
        (btn instanceof HTMLButtonElement && !btn.disabled)
      )
    },
    null,
    { timeout: 180_000 },
  )
  return true
}

/** @param {import('playwright').Page} page */
async function pageEvaluateLiveAppReady(page) {
  return page.evaluate(() => {
    const files = window.__sepzokHostProbe?.studioPlanFiles?.() || {}
    const index = String(files['index.html'] || '')
    const spec = String(files['plan.md'] || '')
    const frames = [...document.querySelectorAll('iframe.preview-frame')].map((iframe) => {
      const srcdoc = 'srcdoc' in iframe ? String(iframe.srcdoc || '') : ''
      let inner = ''
      try {
        inner = iframe.contentDocument?.documentElement?.outerHTML || ''
      } catch {
        inner = ''
      }
      return srcdoc + '\n' + inner
    })
    const preview = frames.join('\n')
    const body = `${index}\n${preview}`
    const empty = /data-pocket-empty-starter/.test(body) && !/合计|记花销|加一笔|金额/.test(index)
    const appHit =
      Boolean(index.trim()) &&
      !/data-pocket-empty-starter/.test(index) &&
      /合计|记花销|加一笔|金额|分类/.test(index)
    const previewHit =
      frames.some((html) => {
        if (/data-pocket-empty-starter/.test(html) && html.length < 4000) return false
        return /合计|记花销|加一笔|金额/.test(html)
      })
    return {
      appHit,
      previewHit,
      empty,
      indexLen: index.length,
      specLen: spec.length,
    }
  })
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function waitLiveAppAfterConfirm(page, locale) {
  const deadline = Date.now() + 420_000
  while (Date.now() < deadline) {
    await acceptLegalReconsent(page, locale)
    await continueQuotaIfNeeded(page, locale)
    const snap = await pageEvaluateLiveAppReady(page)
    if (snap.appHit || snap.previewHit) return snap
    await page.waitForTimeout(500)
  }
  const dump = await dumpLiveCreate(page)
  throw new Error(
    `create-plan-live: no index.html after confirm\n${JSON.stringify(dump, null, 2)}`,
  )
}

/**
 * @param {import('playwright').Page} page
 */
async function waitLiveSpec(page) {
  const deadline = Date.now() + 180_000
  while (Date.now() < deadline) {
    const spec = await page.evaluate(() => {
      const files = window.__sepzokHostProbe?.studioPlanFiles?.() || {}
      return String(files['plan.md'] || '')
    })
    if (
      spec.trim() &&
      !spec.includes('write_file') &&
      !spec.includes('index.html') &&
      /花销|合计|金额/.test(spec)
    ) {
      return spec
    }
    await page.waitForTimeout(500)
  }
  const dump = await dumpLiveCreate(page)
  throw new Error(
    `create-plan-live: no spec plan.md after finish\n${JSON.stringify(dump, null, 2)}`,
  )
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function clickLiveIdeaExecute(page, locale) {
  const execute = hostCopy(locale, 'studio.createIm.execute')
  const spot = foregroundStudio(page)
    .locator('[data-testid="create-idea-spot"]')
    .getByRole('button', { name: execute, exact: true })
  try {
    await spot.waitFor({ state: 'visible', timeout: 90_000 })
  } catch (err) {
    const dump = await dumpLiveCreate(page)
    throw new Error(
      `create-plan-live: idea spot has no ${execute}\n${JSON.stringify(dump, null, 2)}\n${err}`,
    )
  }
  await spot.click()
}

async function waitLiveTaskPlan(page, locale) {
  const deadline = Date.now() + 360_000
  while (Date.now() < deadline) {
    await acceptLegalReconsent(page, locale)
    await continueQuotaIfNeeded(page, locale)
    const ready = await page.evaluate(() => {
      const files = window.__sepzokHostProbe?.studioPlanFiles?.() || {}
      const task = String(files['plans/1.md'] || '')
      return (
        task.split(/\n/).filter((line) => /- \[[ xX]\]/.test(line)).length >= 2
      )
    })
    if (ready) break
    await page.waitForTimeout(400)
  }
  const files = await readPlanFiles(page)
  const task = String(files['plans/1.md'] || '')
  const checks = task.split(/\n/).filter((line) => /- \[[ xX]\]/.test(line)).length
  if (checks < 2) {
    const dump = await dumpLiveCreate(page)
    throw new Error(
      `create-plan-live: no task list after 360s\n${JSON.stringify(dump, null, 2)}`,
    )
  }
  if (task.includes('做出可玩的第一版') || /ship a playable first version/i.test(task)) {
    throw new Error(`create-plan-live: placeholder task plan\n${task}`)
  }
  if (task.includes(BRIEF_PROMPT) && checks < 2) {
    throw new Error(`create-plan-live: whole brief as one item\n${task}`)
  }
  if (!/加一笔|合计|花销/.test(task)) {
    throw new Error(`create-plan-live: task plan does not match 记花销\n${task}`)
  }
  return files
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function createPlanLiveFlow(locale) {
  const send = hostCopy(locale, 'studio.action.send')
  return {
    id: `create-plan-live-${locale}`,
    flowId: 'create-plan-live',
    title: locale === 'en' ? 'Live LLM create plan' : '真实模型写任务计划',
    needs: 'commercial',
    locale,
    auth: 'live',
    extraQuery: {},
    articleIds: ['start-first'],
    chapterTitles: {
      start: locale === 'en' ? 'Live plan' : '真实计划',
    },
    stepMeta: [
      {
        stepId: 'send-brief',
        title: send,
        chapterId: 'start',
        articleId: 'start-first',
      },
    ],
    async prepareState(page, _session, ctx) {
      await prepareLiveCreate(page, locale, ctx)
      return { locale }
    },
    steps: {
      'send-brief': clickBracket({
        beforeTitle: send,
        clickTitle: send,
        afterTitle: '记花销',
        getTarget: (page) =>
          foregroundStudio(page).locator(
            '.studio-create-sheet-foot .studio-composer-send',
          ),
        getAfterTarget: (page) =>
          foregroundStudio(page).locator('.studio-create-sheet').filter({ visible: true }),
        afterWait: async (page, _session, state) => {
          await clickLiveIdeaExecute(page, state.locale)
          const files = await waitLiveTaskPlan(page, state.locale)
          console.log(
            'create-plan-live plans/1.md\n' +
              String(files['plans/1.md'] || '').slice(0, 1200),
          )
          if (await waitIdleConfirm(page)) {
            const accept = createFootConfirmAction(
              page,
              'create-plan-auto-make-accept',
            )
            const btn = createFootConfirmAction(page, 'create-plan-confirm')
            if (await accept.isVisible().catch(() => false)) {
              const remember = createFootConfirmAction(
                page,
                'create-plan-auto-make-ask',
              ).locator('input[type="checkbox"]')
              if (await remember.isChecked().catch(() => false)) {
                await remember.click()
              }
              await accept.click()
            } else {
              await btn.click()
            }
          }
          await waitLiveAppAfterConfirm(page, state.locale)
          const spec = await waitLiveSpec(page)
          console.log('create-plan-live plan.md\n' + spec.slice(0, 1200))
        },
      }),
    },
  }
}

module.exports = { createPlanLiveFlow }
