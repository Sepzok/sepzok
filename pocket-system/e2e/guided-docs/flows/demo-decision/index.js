// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, waitDock } = require('../host.js')

assertKeyInBothLocales('prompts.capabilityGrant.confirm')

const TEMPLATE_ID = 'demo-decision'
const BRAND = '本机决策'
const JUDGE_LABEL = '判断'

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
    throw new Error(`demo-decision: host probe missing for ${templateId}`)
  }
  if (!copied.id) {
    throw new Error(`demo-decision: copyOfficial ${templateId} returned ${JSON.stringify(copied)}`)
  }
  return copied
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function demoDecisionFlow(locale) {
  return {
    id: `demo-decision-${locale}`,
    flowId: 'demo-decision',
    title: locale === 'en' ? 'On-device decision demo' : '本机决策演示',
    locale,
    auth: 'session',
    chapterTitles: {
      decide: locale === 'en' ? 'On-device decision' : '本机决策',
    },
    stepMeta: [
      {
        stepId: 'open',
        title: locale === 'en' ? 'Open demo' : '打开演示',
        chapterId: 'decide',
      },
      {
        stepId: 'judge',
        title: JUDGE_LABEL,
        chapterId: 'decide',
      },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await page.waitForFunction(
        () => typeof window['__sepzokHostProbe']?.copyOfficial === 'function',
        null,
        { timeout: 15_000 },
      )
      const copied = await copyOfficial(page, TEMPLATE_ID)
      const opened = await page.evaluate((appId) => {
        const probe = window['__sepzokHostProbe']
        return probe.openApp(appId)
      }, copied.id)
      if (!opened || opened.ok !== true) {
        throw new Error(`demo-decision: openApp failed ${JSON.stringify(opened)}`)
      }
      return { appId: copied.id }
    },
    steps: {
      open: defineActions([
        {
          actionId: 'grant-and-see',
          type: 'click',
          title: hostCopy(locale, 'prompts.capabilityGrant.confirm'),
          captureStill: true,
          run: async (page, session, state) => {
            const allow = hostCopy(locale, 'prompts.capabilityGrant.confirm')
            const dialog = page.getByRole('dialog').filter({ visible: true })
            const btn = page
              .getByRole('button', { name: allow, exact: true })
              .filter({ visible: true })
            const deadline = Date.now() + 20_000
            let box = null
            while (Date.now() < deadline) {
              if ((await dialog.count()) > 0 && (await btn.count()) > 0) {
                box = await btn.first().boundingBox().catch(() => null)
                await btn.first().click()
                break
              }
              await page
                .evaluate(async (appId) => {
                  const probe = window['__sepzokHostProbe']
                  if (appId && typeof probe?.grantRequested === 'function') {
                    return probe.grantRequested(appId)
                  }
                  return null
                }, state.appId)
                .catch(() => null)
              await page.waitForTimeout(400)
            }
            if ((await dialog.count()) > 0 && (await btn.count()) > 0) {
              box = await btn.first().boundingBox().catch(() => null)
              await btn.first().click()
            }
            const frame = runAppFrame(page)
            await frame.locator('.brand').waitFor({ state: 'visible', timeout: 20_000 })
            const brand = ((await frame.locator('.brand').textContent()) || '').trim()
            if (!brand.includes(BRAND)) {
              throw new Error(`demo-decision: brand missing ${JSON.stringify(brand)}`)
            }
            await frame.locator('#btn-go').waitFor({ state: 'visible', timeout: 10_000 })
            await frame.locator('#mode-row .chip[data-mode="choice"]').waitFor({
              state: 'visible',
              timeout: 5_000,
            })
            return session.docClick(page, frame.locator('.brand'), {
              label: brand,
              click: false,
              cursor: { x: box?.x ?? 0, y: box?.y ?? 0 },
            })
          },
        },
      ]),
      judge: defineActions([
        {
          actionId: 'run-choice',
          type: 'click',
          title: JUDGE_LABEL,
          captureStill: true,
          run: async (page, session) => {
            const frame = runAppFrame(page)
            const go = frame.locator('#btn-go')
            await go.waitFor({ state: 'visible', timeout: 10_000 })
            const pill =
              ((await frame.locator('#cap-pill').textContent().catch(() => '')) || '').trim()
            // Wait for desktop on-device host so canUseOnDeviceLaya can flip on.
            await page
              .waitForFunction(async () => {
                try {
                  const res = await fetch('/__sepzok/ondevice/ok')
                  return res.ok
                } catch {
                  return false
                }
              }, null, { timeout: 15_000 })
              .catch(() => null)
            const box = await go.boundingBox().catch(() => null)
            await go.evaluate((el) => {
              if (el instanceof HTMLElement) el.click()
            })
            const deadline = Date.now() + 120_000
            let out = ''
            let toast = ''
            let ok = false
            let honestFail = false
            while (Date.now() < deadline) {
              out = (await frame.locator('#out').textContent().catch(() => '')) || ''
              toast =
                (await frame.locator('#toast').textContent().catch(() => '')) || ''
              const blob = `${out}\n${toast}\n${pill}`
              if (/已判断/.test(toast) && /选择：/.test(out)) {
                ok = true
                break
              }
              if (
                /判断失败/.test(out) ||
                /还不能做本机决策|need_installed|多语言决策|判断失败/.test(blob) ||
                pill.includes('未就绪')
              ) {
                honestFail = true
                break
              }
              await page.waitForTimeout(300)
            }
            const blob = `${out}\n${toast}\n${pill}`
            if (!ok && !honestFail) {
              throw new Error(
                `demo-decision: expected decision or honest failure, got ${JSON.stringify(blob)}`,
              )
            }
            if (ok && !/选择：\s*[ABC]/.test(out)) {
              throw new Error(`demo-decision: success without A/B/C choice ${JSON.stringify(out)}`)
            }
            return session.docClick(page, frame.locator('#out'), {
              label: ok ? out.slice(0, 40) : `${pill || 'fail'}:${out.slice(0, 30)}`,
              click: false,
              cursor: { x: box?.x ?? 0, y: box?.y ?? 0 },
            })
          },
        },
      ]),
    },
    async assert(page) {
      const frame = runAppFrame(page)
      const brand = ((await frame.locator('.brand').textContent()) || '').trim()
      if (!brand.includes(BRAND)) {
        throw new Error(`demo-decision: assert brand ${JSON.stringify(brand)}`)
      }
      const out = (await frame.locator('#out').textContent().catch(() => '')) || ''
      const pill =
        ((await frame.locator('#cap-pill').textContent().catch(() => '')) || '').trim()
      const ok = /选择：\s*[ABC]/.test(out) && !/判断失败/.test(out)
      const fail =
        /判断失败|还不能做本机决策/.test(out) ||
        pill.includes('未就绪') ||
        // Toast-only fail left the placeholder; still counts as honest fail path.
        (/还没有判断/.test(out) && pill.includes('未就绪'))
      if (!ok && !fail) {
        throw new Error(
          `demo-decision: assert expected choice or honest fail, got out=${JSON.stringify(out)} pill=${JSON.stringify(pill)}`,
        )
      }
    },
  }
}

module.exports = { demoDecisionFlow }
