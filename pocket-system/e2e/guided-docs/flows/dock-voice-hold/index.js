// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, waitDock } = require('../host.js')

assertKeyInBothLocales('chrome.chatHold.dragHint')
assertKeyInBothLocales('chrome.dock.holdToTalk')
assertKeyInBothLocales('chrome.home.messageInput')

/**
 * Long-press the bottom composer. The finger is already in the input, so
 * voice arms without a drag. Icon holds still use the drag hint.
 *
 * @param {'zh-CN' | 'en'} locale
 */
function dockVoiceHoldFlow(locale) {
  const entry = hostCopy(locale, 'chrome.home.messageInput')
  return {
    id: `dock-voice-hold-${locale}`,
    flowId: 'dock-voice-hold',
    title: locale === 'en' ? 'Open conversation from the dock' : '从底栏进入对话',
    locale,
    auth: 'session',
    chapterTitles: { dock: locale === 'en' ? 'Home' : '首页' },
    stepMeta: [{ stepId: 'hold', title: entry, chapterId: 'dock' }],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      return {}
    },
    steps: {
      hold: defineActions([
        {
          actionId: 'hold-blank-strip',
          type: 'move',
          title: entry,
          captureStill: true,
          run: async (page, session) => {
            const composer = page.getByTestId('root-host-chat-composer')
            await composer.waitFor({ state: 'visible', timeout: 15_000 })
            const box = await composer.boundingBox()
            if (!box) throw new Error('dock-voice-hold: root composer has no box')
            const x = box.x + box.width / 2
            const y = box.y + box.height / 2
            await page.mouse.move(x, y)
            await page.mouse.down()
            try {
              const list = page
                .locator(
                  '.library-store:not([inert]) [data-guide-target="new-chat"]',
                )
                .filter({ visible: true })
                .first()
              await list.waitFor({ state: 'visible', timeout: 8_000 })
              return session.docClick(page, list, {
                click: false,
                label: 'hold-blank-strip',
              })
            } catch (err) {
              await page.mouse.up().catch(() => {})
              throw err
            }
          },
        },
        {
          actionId: 'release',
          type: 'custom',
          title: locale === 'en' ? 'Release' : '松手',
          run: async (page) => {
            await page.mouse.up()
            await page
              .locator(
                '.library-store:not([inert]) [data-guide-target="new-chat"]',
              )
              .filter({ visible: true })
              .first()
              .waitFor({ state: 'visible', timeout: 15_000 })
          },
        },
      ]),
    },
    async assert(page) {
      await page
        .locator('.library-store:not([inert]) [data-guide-target="new-chat"]')
        .filter({ visible: true })
        .first()
        .waitFor({ state: 'visible', timeout: 10_000 })
      await page
        .locator('[data-guide-target="voice-chat"]')
        .waitFor({ state: 'hidden', timeout: 1_000 })
        .catch(() => {})
      if (
        (await page.locator('[data-guide-target="voice-chat"]').count()) > 0
      ) {
        throw new Error('dock-voice-hold: pinned dictation row is still listed')
      }
    },
  }
}

module.exports = { dockVoiceHoldFlow }
