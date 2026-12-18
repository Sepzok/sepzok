// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, waitDock } = require('../host.js')

assertKeyInBothLocales('prompts.capabilityGrant.confirm')
assertKeyInBothLocales('prompts.capabilityGrant.invoke.title')
assertKeyInBothLocales('prompts.capabilityGrant.deny')
assertKeyInBothLocales('chrome.ports.notice.view')

const PROVIDE_ID = 'demo-action-provide'
const INVOKE_ID = 'demo-action-invoke'
const SEND_LABEL = '送到记一条'

/**
 * RunView iframe, not the home preset runner.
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
 * @param {string} templateId
 */
async function copyOfficial(page, templateId) {
  const copied = await page.evaluate(async (id) => {
    const probe = window['__sepzokHostProbe']
    if (!probe || typeof probe.copyOfficial !== 'function') {
      return { error: 'no_probe' }
    }
    return probe.copyOfficial(id)
  }, templateId)
  if (!copied || copied.error === 'no_probe') {
    throw new Error(`demo-action-invoke: host probe missing for ${templateId}`)
  }
  if (!copied.id) {
    throw new Error(`demo-action-invoke: copyOfficial ${templateId} returned ${JSON.stringify(copied)}`)
  }
  return copied
}

/**
 * Sandboxed srcdoc iframes hide contentDocument from the parent page.
 * Read the run iframe through Playwright's frame locator.
 * @param {import('playwright').Page} page
 * @param {string} line
 */
async function providerHasLine(page, line) {
  try {
    const frame = runAppFrame(page)
    const out = frame.locator('#out')
    if ((await out.count()) < 1) return false
    const outText = (await out.textContent()) || ''
    const slipText =
      (await frame.locator('#log strong').first().textContent().catch(() => '')) || ''
    const blob = `${outText}\n${slipText}`
    return blob.includes(line) && blob.includes('其它应用送来')
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (/destroyed|navigation|detached|Target closed/i.test(msg)) return false
    throw err
  }
}

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 * @param {string} line
 */
async function waitProviderReceived(page, locale, line) {
  const allow = hostCopy(locale, 'prompts.capabilityGrant.confirm')
  const viewLabel = hostCopy(locale, 'chrome.ports.notice.view')
  const noticeDeadline = Date.now() + 12_000
  let sawNotice = false
  while (Date.now() < noticeDeadline) {
    const btn = page
      .getByRole('button', { name: allow, exact: true })
      .filter({ visible: true })
    if ((await btn.count()) > 0) {
      await btn.first().click().catch(() => {})
    }
    const notice = page.locator('[data-testid="port-host-notice"]')
    const host = page.locator('.port-host-notice-host').filter({ visible: true })
    if (
      (await notice.isVisible().catch(() => false)) ||
      (await host.count()) > 0
    ) {
      sawNotice = true
      const viewBtn = page
        .locator('[data-testid="port-host-notice-view"]')
        .or(page.getByRole('button', { name: viewLabel, exact: true }))
        .filter({ visible: true })
      if ((await viewBtn.count()) < 1) {
        throw new Error('demo-action-invoke: notice without view')
      }
      await viewBtn.first().click()
      break
    }
    await page.waitForTimeout(200)
  }
  if (!sawNotice) {
    let frameDump = { out: '', route: '', pill: '' }
    try {
      const frame = runAppFrame(page)
      frameDump = {
        out: (await frame.locator('#out').textContent().catch(() => '')) || '',
        route:
          (await frame.locator('#route-lead').textContent().catch(() => '')) ||
          '',
        pill:
          (await frame.locator('#cap-pill').textContent().catch(() => '')) || '',
      }
    } catch (err) {
      frameDump = {
        out: '',
        route: '',
        pill: '',
        error: err instanceof Error ? err.message : String(err),
      }
    }
    const dump = await page.evaluate(() => {
      const host = document.querySelector('.port-host-notice-host')
      const hist =
        history.state && typeof history.state === 'object' ? history.state : {}
      return {
        hostText: host?.textContent || '',
        bodySnippet: (document.body?.innerText || '').slice(0, 400),
        histView: hist.view || null,
        histAppId: hist.appId || null,
      }
    })
    throw new Error(
      `demo-action-invoke: no port-host-notice after invoke ${JSON.stringify({ ...dump, frame: frameDump })}`,
    )
  }
  const deadline = Date.now() + 20_000
  while (Date.now() < deadline) {
    if (await providerHasLine(page, line)) return
    await page.waitForTimeout(200)
  }
  let dump = { out: '', slip: '', pill: '' }
  try {
    const frame = runAppFrame(page)
    dump = {
      out: (await frame.locator('#out').textContent().catch(() => '')) || '',
      slip: (await frame.locator('#log strong').first().textContent().catch(() => '')) || '',
      pill: (await frame.locator('#cap-pill').textContent().catch(() => '')) || '',
    }
  } catch (err) {
    dump = { out: '', slip: '', pill: '', error: err instanceof Error ? err.message : String(err) }
  }
  throw new Error(
    `demo-action-invoke: provider did not receive the line ${JSON.stringify(dump)}`,
  )
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function demoActionInvokeFlow(locale) {
  return {
    id: `demo-action-invoke-${locale}`,
    flowId: 'demo-action-invoke',
    title: locale === 'en' ? 'Call Log a line' : '调用记一条',
    locale,
    auth: 'session',
    chapterTitles: { invoke: locale === 'en' ? 'Call Log a line' : '调用记一条' },
    stepMeta: [
      {
        stepId: 'grant',
        title: hostCopy(locale, 'prompts.capabilityGrant.confirm'),
        chapterId: 'invoke',
      },
      { stepId: 'send', title: SEND_LABEL, chapterId: 'invoke' },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await page.waitForFunction(
        () => typeof window['__sepzokHostProbe']?.copyOfficial === 'function',
        null,
        { timeout: 15_000 },
      )
      await copyOfficial(page, PROVIDE_ID)
      const invoke = await copyOfficial(page, INVOKE_ID)
      const opened = await page.evaluate((appId) => {
        const probe = window['__sepzokHostProbe']
        return probe.openApp(appId)
      }, invoke.id)
      if (!opened || opened.ok !== true) {
        throw new Error(`demo-action-invoke: openApp failed ${JSON.stringify(opened)}`)
      }
      return { line: `下午三点开会 ${Date.now()}` }
    },
    steps: {
      grant: defineActions([
        {
          actionId: 'allow',
          type: 'click',
          title: hostCopy(locale, 'prompts.capabilityGrant.confirm'),
          captureStill: true,
          run: async (page) => {
            const allow = hostCopy(locale, 'prompts.capabilityGrant.confirm')
            const dialog = page.getByRole('dialog').filter({ visible: true })
            const btn = page
              .getByRole('button', { name: allow, exact: true })
              .filter({ visible: true })
            const deadline = Date.now() + 20_000
            let box = null
            while (Date.now() < deadline) {
              if ((await dialog.count()) > 0 && (await btn.count()) > 0) {
                const title =
                  (await dialog.first().getAttribute('aria-label')) || ''
                if (!/记一条|Log a line|调用/.test(title)) {
                  throw new Error(
                    `demo-action-invoke: grant title missing app names ${JSON.stringify(title)}`,
                  )
                }
                const body = (await dialog.first().innerText()) || ''
                if (/密码|密钥|password|api key/i.test(body)) {
                  throw new Error(
                    'demo-action-invoke: light-app grant still mentions secrets',
                  )
                }
                box = await btn.first().boundingBox().catch(() => null)
                await btn.first().click()
                break
              }
              await page.waitForTimeout(400)
            }
            if ((await dialog.count()) > 0 && (await btn.count()) > 0) {
              box = await btn.first().boundingBox().catch(() => null)
              await btn.first().click()
            }
            await runAppFrame(page).locator('#btn-send').waitFor({
              state: 'visible',
              timeout: 20_000,
            })
            return { cursor: { x: box?.x ?? 0, y: box?.y ?? 0 } }
          },
        },
      ]),
      send: defineActions([
        {
          actionId: 'type',
          type: 'custom',
          title: locale === 'en' ? 'Write a line' : '写一句',
          run: async (page, _session, state) => {
            const field = runAppFrame(page).locator('#text')
            await field.waitFor({ state: 'visible', timeout: 10_000 })
            await field.fill(state.line)
            const typed = await field.inputValue()
            if (typed !== state.line) {
              throw new Error(`demo-action-invoke: textarea still ${JSON.stringify(typed)}`)
            }
          },
        },
        {
          actionId: 'click',
          type: 'click',
          title: SEND_LABEL,
          run: async (page, _session, _state) => {
            const frame = runAppFrame(page)
            const send = frame.locator('#btn-send')
            await send.waitFor({ state: 'visible', timeout: 10_000 })
            // listCapabilities can lag behind copyOfficial; sending too early
            // leaves invoke on 「正在送出」without a host notice.
            try {
              await frame.locator('#cap-pill.is-ok').waitFor({
                state: 'visible',
                timeout: 20_000,
              })
            } catch (err) {
              const dump = {
                out:
                  (await frame.locator('#out').textContent().catch(() => '')) ||
                  '',
                route:
                  (await frame
                    .locator('#route-lead')
                    .textContent()
                    .catch(() => '')) || '',
                pill:
                  (await frame
                    .locator('#cap-pill')
                    .textContent()
                    .catch(() => '')) || '',
              }
              throw new Error(
                `demo-action-invoke: route not ready before send ${JSON.stringify(dump)}\n${err}`,
              )
            }
            const box = await send.boundingBox().catch(() => null)
            await send.evaluate((el) => {
              if (el instanceof HTMLElement) el.click()
            })
            return { cursor: { x: box?.x ?? 0, y: box?.y ?? 0 } }
          },
        },
        {
          actionId: 'received',
          type: 'move',
          title: locale === 'en' ? 'Log a line received it' : '记一条已收下',
          captureStill: true,
          run: async (page, session, state) => {
            await waitProviderReceived(page, locale, state.line)
            const slip = runAppFrame(page).locator('#log strong').first()
            await slip.waitFor({ state: 'visible', timeout: 5_000 })
            return session.docClick(page, slip, { label: state.line, click: false })
          },
        },
      ]),
    },
    async assert(page, _ctx, state) {
      if (!(await providerHasLine(page, state.line))) {
        throw new Error('demo-action-invoke: provider must show the sent line')
      }
      const frame = runAppFrame(page)
      const blocked = frame.getByText('先把「记一条」加到应用库', { exact: false })
      if ((await blocked.count()) > 0) {
        throw new Error('demo-action-invoke: still on the invoke not-found path')
      }
    },
  }
}

module.exports = { demoActionInvokeFlow }
