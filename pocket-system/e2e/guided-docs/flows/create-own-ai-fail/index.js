// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const {
  gotoHost,
  waitDock,
  openCreateCatalog,
  foregroundStudio,
} = require('../host.js')
const { typeCreateComposer } = require('../create-expense/index.js')

const FLOW_KEYS = [
  'studio.action.send',
  'studio.composer.plus',
  'studio.composer.model',
  'studio.composer.provider.byok',
  'studio.error.apiKeyRequired',
  'studio.createIm.errorDetail',
  'chrome.common.copy',
  'studio.createIm.sendOfficial',
]
for (const key of FLOW_KEYS) assertKeyInBothLocales(key)

const EMPTY_BYOK_MODEL = 'deepseek-flash'

/**
 * Empty-key own AI + official leftover writer. Boot rewrite must not drop this.
 */
function writeEmptyOwnAiIntoLocalStorage() {
  localStorage.setItem('sepzok.cloud.preferOfficial.v1', '1')
  localStorage.setItem('sepzok.ai.byokUi', '1')
  localStorage.setItem('sepzok.ai.migratedByokToOfficial.v1', '1')
  const officialBindings = {
    turbo: { providerId: 'pocket_official', modelId: 'qwen3.5-flash' },
    standard: { providerId: 'pocket_official', modelId: 'qwen3.5-flash' },
    siege: { providerId: 'pocket_official', modelId: 'qwen3.5-plus' },
    uncapped: { providerId: 'pocket_official', modelId: 'qwen3.5-plus' },
  }
  localStorage.setItem(
    'sepzok.settings.v1',
    JSON.stringify({
      providers: [
        {
          id: 'pocket_official',
          kind: 'pocket_official',
          name: '随造官方',
          models: [
            { id: 'qwen3.5-flash', billingEnabled: true, billingMethod: 'cloud_quota' },
            { id: 'qwen3.5-plus', billingEnabled: true, billingMethod: 'cloud_quota' },
          ],
        },
        {
          id: 'byok_deepseek',
          kind: 'chat_completions',
          name: 'DeepSeek',
          baseUrl: 'https://api.deepseek.com/v1',
          apiKey: '',
          models: [
            { id: 'deepseek-flash', billingEnabled: true, billingMethod: 'cny_token' },
            { id: 'deepseek-v4-pro', billingEnabled: true, billingMethod: 'cny_token' },
          ],
        },
      ],
      effortBindings: officialBindings,
      configSets: {
        default: {
          id: 'default',
          name: 'default',
          isDefault: true,
          bindings: { text: officialBindings },
        },
      },
      aiTransport: 'pocket_proxy',
    }),
  )
  const raw = localStorage.getItem('sepzok.settings.v1') || ''
  let keyLen = -1
  let writer = ''
  try {
    const parsed = JSON.parse(raw)
    const byok = (parsed.providers || []).find((p) => p && p.id === 'byok_deepseek')
    keyLen = String((byok && byok.apiKey) || '').length
    writer = String(parsed.effortBindings?.standard?.providerId || '')
  } catch {
    /* ignore */
  }
  return { keyLen, writer, byokUi: localStorage.getItem('sepzok.ai.byokUi') }
}

/**
 * @param {import('playwright').Page} page
 */
async function ensureEmptyOwnAi(page) {
  const snap = await page.evaluate(writeEmptyOwnAiIntoLocalStorage)
  if (!snap || snap.keyLen !== 0 || snap.writer !== 'pocket_official' || snap.byokUi !== '1') {
    throw new Error(`create-own-ai-fail: empty own-AI seed failed ${JSON.stringify(snap)}`)
  }
}

/**
 * @param {import('playwright').Page} page
 * @param {string} label
 */
async function openPlusTab(page, label) {
  const panel = page.locator('.studio-plus-panel').filter({ visible: true })
  const tabBtn = panel.locator('[role="tab"][data-plus-tab]', { hasText: label }).first()
  await tabBtn.waitFor({ state: 'attached', timeout: 8_000 })
  await tabBtn.evaluate((el) => {
    const list = el.parentElement
    if (list) {
      const left = el.offsetLeft
      const right = left + el.offsetWidth
      if (left < list.scrollLeft) list.scrollLeft = left
      else if (right > list.scrollLeft + list.clientWidth) {
        list.scrollLeft = right - list.clientWidth
      }
    }
  })
  await tabBtn.click()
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
 * @param {'zh-CN' | 'en'} locale
 */
function createOwnAiFailFlow(locale) {
  const modelTab = hostCopy(locale, 'studio.composer.model')
  const ownAi = hostCopy(locale, 'studio.composer.provider.byok')
  const needAi = hostCopy(locale, 'studio.error.apiKeyRequired')
  const detail = hostCopy(locale, 'studio.createIm.errorDetail')
  const copy = hostCopy(locale, 'chrome.common.copy')
  const sendOfficial = hostCopy(locale, 'studio.createIm.sendOfficial')
  const send = hostCopy(locale, 'studio.action.send')

  return {
    id: `create-own-ai-fail-${locale}`,
    flowId: 'create-own-ai-fail',
    title: locale === 'en' ? 'Own AI send fails without a key' : '自备密钥 无钥匙发送失败',
    locale,
    auth: 'session',
    needs: 'commercial',
    chapterTitles: {
      own: locale === 'en' ? 'Own AI' : '自备密钥',
    },
    stepMeta: [{ stepId: 'pick-and-send', title: send, chapterId: 'own' }],
    async prepareState(page, _session, ctx) {
      await page.addInitScript(writeEmptyOwnAiIntoLocalStorage)
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await ensureEmptyOwnAi(page)
      const replay = await page.evaluate(() =>
        Boolean(window.__sepzokHostProbe?.createReplayActive?.()),
      )
      if (replay) {
        throw new Error('create-own-ai-fail: replay plugin is on')
      }
      await openCreateCatalog(page)
      const newChat = page
        .locator('[data-guide-target="new-chat"]')
        .filter({ visible: true })
      await newChat.first().waitFor({ state: 'visible', timeout: 15_000 })
      await newChat.first().click()
      const workSheet = page
        .locator('[data-testid="create-work-sheet"]')
        .filter({ visible: true })
        .first()
      try {
        await workSheet.waitFor({ state: 'visible', timeout: 12_000 })
      } catch (err) {
        const info = await page.evaluate(() => ({
          sheets: document.querySelectorAll('[data-testid="create-work-sheet"]').length,
          settings: Boolean(document.querySelector('.page.settings-page')),
          heading: (document.querySelector('h1')?.textContent || '').trim().slice(0, 40),
        }))
        throw new Error(
          `create-own-ai-fail: sheet missing ${JSON.stringify(info)} (${err instanceof Error ? err.message : err})`,
        )
      }
      await ensureEmptyOwnAi(page)
      return {}
    },
    steps: {
      'pick-and-send': defineActions([
        {
          actionId: 'pick-own-ai-and-send',
          type: 'custom',
          title: send,
          run: async (page) => {
            const sheet = foregroundStudio(page).locator('.studio-create-sheet')
            const plusBtn = sheet.locator('.studio-composer-plus').filter({ visible: true })
            await plusBtn.first().waitFor({ state: 'visible', timeout: 15_000 })
            await plusBtn.first().click()
            const panel = page.locator('.studio-plus-panel').filter({ visible: true })
            await panel.waitFor({ state: 'visible', timeout: 8_000 })
            await openPlusTab(page, modelTab)
            const ownTab = panel.locator('.studio-plus-provider', { hasText: ownAi }).first()
            await ownTab.waitFor({ state: 'visible', timeout: 8_000 })
            await ownTab.click()
            const flash = panel
              .locator('.studio-plus-model', { hasText: EMPTY_BYOK_MODEL })
              .first()
            await flash.waitFor({ state: 'visible', timeout: 8_000 })
            await flash.click()
            const selected = await flash.getAttribute('aria-selected')
            if (selected !== 'true') {
              throw new Error('create-own-ai-fail: deepseek-flash not selected')
            }
            const bind = await page.evaluate(() => {
              try {
                const parsed = JSON.parse(localStorage.getItem('sepzok.settings.v1') || '{}')
                return {
                  providerId: String(parsed.effortBindings?.standard?.providerId || ''),
                  modelId: String(parsed.effortBindings?.standard?.modelId || ''),
                  keyLen: String(
                    (parsed.providers || []).find((p) => p && p.id === 'byok_deepseek')
                      ?.apiKey || '',
                  ).length,
                }
              } catch {
                return { providerId: '', modelId: '', keyLen: -1 }
              }
            })
            if (bind.providerId !== 'byok_deepseek' || bind.modelId !== EMPTY_BYOK_MODEL) {
              throw new Error(
                `create-own-ai-fail: picker did not bind own AI ${JSON.stringify(bind)}`,
              )
            }
            if (bind.keyLen !== 0) {
              throw new Error(`create-own-ai-fail: expected empty key ${JSON.stringify(bind)}`)
            }
            const dismiss = page
              .locator('.studio-plus-backdrop')
              .filter({ visible: true })
              .first()
            await dismiss.click()
            await panel.waitFor({ state: 'hidden', timeout: 8_000 })

            const counter = attachLlmHopCounter(page)
            try {
              await typeCreateComposer(page, '记一条')
              await sheet.locator('.studio-create-sheet-foot .studio-composer-send').click()
              const err = sheet.getByText(needAi, { exact: true }).filter({ visible: true })
              await err.first().waitFor({ state: 'visible', timeout: 20_000 })
              const fold = sheet.locator('.studio-im-error-fold').filter({ visible: true })
              await fold.first().waitFor({ state: 'visible', timeout: 8_000 })
              for (const label of [detail, copy, sendOfficial]) {
                if ((await fold.getByText(label, { exact: true }).count()) < 1) {
                  throw new Error(`create-own-ai-fail: missing ${label}`)
                }
              }
              if (counter.hops.byok > 0 || counter.hops.official > 0) {
                throw new Error(
                  `create-own-ai-fail: hit live LLM hops=${JSON.stringify(counter.hops)}`,
                )
              }
            } finally {
              counter.stop()
            }
          },
        },
      ]),
    },
  }
}

module.exports = { createOwnAiFailFlow }
