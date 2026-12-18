// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { clickBracket } = require('../_util.js')
const {
  byName,
  foregroundStudio,
  gotoHost,
  openCreateCatalog,
  waitDock,
} = require('../host.js')

const FLOW_KEYS = ['library.chats.new', 'studio.newChat.confirm']
for (const key of FLOW_KEYS) assertKeyInBothLocales(key)

/**
 * New chat opens the studio. The phone / computer / official sheet stays absent,
 * including when `pocket-dev-form=1` is on the URL.
 * @param {'zh-CN' | 'en'} locale
 */
function devFormCreateFlow(locale) {
  const newChat = hostCopy(locale, 'library.chats.new')
  const title =
    locale === 'en' ? 'New app opens the studio' : '新建应用进入创作'
  return {
    id: `dev-form-create-${locale}`,
    flowId: 'dev-form-create',
    title,
    locale,
    auth: 'session',
    chapterTitles: {
      create: locale === 'en' ? 'Create' : '创建',
    },
    stepMeta: [{ stepId: 'create', title: newChat, chapterId: 'create' }],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, {
        locale,
        auth: 'session',
        extra: {
          'pocket-dev-form': '1',
          'pocket-create-replay': 'expense-v1',
        },
      })
      await waitDock(page, locale)
      await page.waitForFunction(
        () => window.__sepzokHostProbe?.createReplayActive?.() === true,
        null,
        { timeout: 20_000 },
      )
      if ((await page.getByTestId('dev-form-sheet').count()) > 0) {
        throw new Error('dev-form: three-choice sheet must not open on load')
      }
      return {}
    },
    steps: {
      create: clickBracket({
        beforeTitle: newChat,
        clickTitle: newChat,
        afterTitle: title,
        label: newChat,
        prep: async (page) => {
          await openCreateCatalog(page)
        },
        getTarget: (page) =>
          page
            .locator('[data-guide-target="new-chat"]')
            .filter({ visible: true })
            .first(),
        afterWait: async (page) => {
          if (page.__androidSurface) {
            const confirm = byName(
              page,
              hostCopy(locale, 'studio.newChat.confirm'),
            ).first()
            const shown = await confirm
              .waitFor({ state: 'visible', timeout: 1_500 })
              .then(() => true)
              .catch(() => false)
            if (shown) await confirm.click()
          }
          await page
            .locator('[data-testid="create-work-sheet"]')
            .waitFor({ state: 'visible', timeout: 30_000 })
          if ((await page.getByTestId('dev-form-sheet').count()) > 0) {
            throw new Error('dev-form: three-choice sheet must stay absent')
          }
          if ((await page.getByTestId('dev-form-option-phone').count()) > 0) {
            throw new Error('dev-form: phone option must stay absent')
          }
        },
        getAfterTarget: (page) =>
          foregroundStudio(page)
            .locator('[data-testid="create-work-sheet"]')
            .first(),
      }),
    },
    async assert(page) {
      const studio = page
        .locator('[data-testid="create-work-sheet"]')
        .filter({ visible: true })
      if ((await studio.count()) < 1) {
        throw new Error('dev-form: studio missing after create')
      }
      if ((await page.getByTestId('dev-form-sheet').count()) > 0) {
        throw new Error('dev-form: three-choice sheet still mounted')
      }
    },
  }
}

module.exports = { devFormCreateFlow }
