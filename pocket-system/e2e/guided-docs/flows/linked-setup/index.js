// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { clickBracket, defineActions } = require('../_util.js')
const { openCreateFromHome } = require('../create-expense/index.js')
const { ensureIdeaScopeOpen } = require('../create-idea/pickIdeaScope.js')
const { byName, foregroundStudio } = require('../host.js')

const FLOW_KEYS = [
  'studio.createIm.kit',
  'studio.createIm.scopeTab.actions',
  'chrome.intlSetup.linkedTitle',
  'chrome.intlSetup.skip',
  'chrome.intlSetup.linked.nearby',
  'chrome.intlSetup.linked.computer',
]
for (const key of FLOW_KEYS) assertKeyInBothLocales(key)

/**
 * @param {import('playwright').Page} page
 * @param {'zh-CN' | 'en'} locale
 */
async function openActionsTab(page, locale) {
  if (
    await page
      .getByTestId('linked-setup-sheet')
      .isVisible()
      .catch(() => false)
  ) {
    return
  }
  const root = foregroundStudio(page)
  await ensureIdeaScopeOpen(page, locale)
  const tabs = root.locator('.studio-create-im-scope-tabs')
  if ((await tabs.count()) < 1 || !(await tabs.first().isVisible().catch(() => false))) {
    const more = root.locator('[data-testid="create-idea-more"]').filter({ visible: true })
    await more.first().waitFor({ state: 'visible', timeout: 15_000 })
    await more.first().click()
    const kitLabel = hostCopy(locale, 'studio.createIm.kit')
    await byName(page, kitLabel).first().waitFor({ state: 'visible', timeout: 8_000 })
    await byName(page, kitLabel).first().click()
  }
  await root.locator('[data-testid="create-idea-kit"]').first().waitFor({
    state: 'visible',
    timeout: 15_000,
  })
  await tabs.first().waitFor({ state: 'visible', timeout: 15_000 })
  const tabLabel = hostCopy(locale, 'studio.createIm.scopeTab.actions')
  const tab = tabs.getByRole('tab', { name: tabLabel, exact: true }).first()
  if ((await tab.getAttribute('aria-selected')) !== 'true') {
    await tab.click({ force: true })
  }
  await page.getByTestId('linked-setup-sheet').waitFor({
    state: 'visible',
    timeout: 15_000,
  })
}

/**
 * @param {'zh-CN' | 'en'} locale
 */
function linkedSetupFlow(locale) {
  const title = hostCopy(locale, 'chrome.intlSetup.linkedTitle')
  const skip = hostCopy(locale, 'chrome.intlSetup.skip')

  return {
    id: `linked-setup-${locale}`,
    flowId: 'linked-setup',
    title: locale === 'en' ? 'Linked setup sheet' : '联动引导卡',
    locale,
    auth: 'session',
    chapterTitles: {
      create: locale === 'en' ? 'Create' : '创建',
    },
    stepMeta: [
      { stepId: 'open', title: title, chapterId: 'create' },
      { stepId: 'skip', title: skip, chapterId: 'create' },
    ],
    async prepareState(page, _session, ctx) {
      await openCreateFromHome(page, locale, ctx, {
        'pocket-linked-setup': '1',
      })
      return {}
    },
    steps: {
      open: defineActions([
        {
          actionId: 'show',
          type: 'move',
          title,
          captureStill: true,
          run: async (page, session) => {
            await openActionsTab(page, locale)
            const nearby = page.getByTestId('linked-setup-option-nearby')
            const computer = page.getByTestId('linked-setup-option-computer')
            await nearby.waitFor({ state: 'visible', timeout: 5_000 })
            await computer.waitFor({ state: 'visible', timeout: 5_000 })
            if ((await page.getByTestId('dev-form-option-phone').count()) > 0) {
              throw new Error('linked-setup: must not show AI four options')
            }
            return session.docClick(page, nearby, {
              click: false,
              label: title,
            })
          },
        },
      ]),
      skip: clickBracket({
        beforeTitle: skip,
        clickTitle: skip,
        afterTitle: skip,
        label: skip,
        getTarget: (page) => page.getByTestId('linked-setup-skip'),
        afterWait: async (page) => {
          await page.getByTestId('linked-setup-sheet').waitFor({
            state: 'hidden',
            timeout: 10_000,
          })
        },
        getAfterTarget: (page) =>
          foregroundStudio(page).locator('.studio-create-im-scope-tabs').first(),
      }),
    },
    async assert(page) {
      const dismissed = await page.evaluate(
        () => localStorage.getItem('sepzok.intl.linkedSetup.dismissed.v1'),
      )
      if (dismissed !== '1') {
        throw new Error(`linked-setup: dismiss not stored (${dismissed})`)
      }
    },
  }
}

module.exports = { linkedSetupFlow }
