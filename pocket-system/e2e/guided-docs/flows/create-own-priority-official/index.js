// @ts-check
/**
 * Own-AI-first + signed-in official leftovers: create must keep the official
 * writer (composer online; send must not die on apiKeyRequired).
 */
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const {
  gotoHost,
  waitDock,
  openCreateCatalog,
  foregroundStudio,
} = require('../host.js')
const { typeCreateComposer } = require('../create-expense/index.js')

assertKeyInBothLocales('studio.composer.placeholder.online')
assertKeyInBothLocales('studio.composer.placeholder.offline')
assertKeyInBothLocales('studio.error.apiKeyRequired')
assertKeyInBothLocales('studio.action.send')

function writeOwnFirstOfficialIntoLocalStorage() {
  localStorage.setItem('sepzok.cloud.preferOfficial.v1', '0')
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
            {
              id: 'qwen3.5-flash',
              billingEnabled: true,
              billingMethod: 'cloud_quota',
            },
            {
              id: 'qwen3.5-plus',
              billingEnabled: true,
              billingMethod: 'cloud_quota',
            },
          ],
        },
        {
          id: 'byok_deepseek',
          kind: 'chat_completions',
          name: 'DeepSeek',
          baseUrl: 'https://api.deepseek.com/v1',
          apiKey: '',
          models: [
            {
              id: 'deepseek-flash',
              billingEnabled: true,
              billingMethod: 'cny_token',
            },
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
  let writer = ''
  try {
    writer = String(
      JSON.parse(localStorage.getItem('sepzok.settings.v1') || '{}')
        .effortBindings?.standard?.providerId || '',
    )
  } catch {
    writer = ''
  }
  return {
    prefer: localStorage.getItem('sepzok.cloud.preferOfficial.v1'),
    writer,
  }
}

/**
 * @param {import('playwright').Page} page
 */
async function ensureOwnFirstOfficial(page) {
  const snap = await page.evaluate(writeOwnFirstOfficialIntoLocalStorage)
  if (!snap || snap.prefer !== '0' || snap.writer !== 'pocket_official') {
    throw new Error(
      `create-own-priority-official: seed failed ${JSON.stringify(snap)}`,
    )
  }
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function createOwnPriorityOfficialFlow(locale) {
  const onlinePh = hostCopy(locale, 'studio.composer.placeholder.online')
  const offlinePh = hostCopy(locale, 'studio.composer.placeholder.offline')
  const needAi = hostCopy(locale, 'studio.error.apiKeyRequired')
  const send = hostCopy(locale, 'studio.action.send')

  return {
    id: `create-own-priority-official-${locale}`,
    flowId: 'create-own-priority-official',
    title:
      locale === 'en'
        ? 'Own-first keeps signed-in official create'
        : '自带优先下已登录官方仍可创作',
    locale,
    auth: 'session',
    needs: 'commercial',
    chapterTitles: {
      own: locale === 'en' ? 'Own first' : '自带优先',
    },
    stepMeta: [{ stepId: 'open-and-send', title: send, chapterId: 'own' }],
    async prepareState(page, _session, ctx) {
      await page.addInitScript(writeOwnFirstOfficialIntoLocalStorage)
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await ensureOwnFirstOfficial(page)
      const replay = await page.evaluate(() =>
        Boolean(window.__sepzokHostProbe?.createReplayActive?.()),
      )
      if (replay) {
        throw new Error('create-own-priority-official: replay plugin is on')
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
          `create-own-priority-official: sheet missing ${JSON.stringify(info)} (${err instanceof Error ? err.message : err})`,
        )
      }
      await ensureOwnFirstOfficial(page)
      return {}
    },
    steps: {
      'open-and-send': defineActions([
        {
          actionId: 'assert-online-and-send',
          type: 'custom',
          title: send,
          run: async (page) => {
            const sheet = foregroundStudio(page).locator('.studio-create-sheet')
            const composer = sheet.locator('textarea').first()
            await composer.waitFor({ state: 'visible', timeout: 20_000 })
            const placeholder = String(
              (await composer.getAttribute('placeholder')) || '',
            )
            if (placeholder === offlinePh) {
              throw new Error(
                `create-own-priority-official: composer offline under own-first+session placeholder=${JSON.stringify(placeholder)} want=${JSON.stringify(onlinePh)}`,
              )
            }

            await typeCreateComposer(page, '测一下自带优先下还能创作')
            await sheet
              .locator('.studio-create-sheet-foot .studio-composer-send')
              .click()
            const err = sheet
              .getByText(needAi, { exact: true })
              .filter({ visible: true })
            const appeared = await err
              .first()
              .waitFor({ state: 'visible', timeout: 4_000 })
              .then(() => true)
              .catch(() => false)
            if (appeared) {
              throw new Error(
                'create-own-priority-official: send hit apiKeyRequired under own-first+official session',
              )
            }
          },
        },
      ]),
    },
  }
}

module.exports = { createOwnPriorityOfficialFlow }
