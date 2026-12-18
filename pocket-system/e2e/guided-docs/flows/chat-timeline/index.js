// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, waitDock } = require('../host.js')

assertKeyInBothLocales('chat.timeline.earlier')

/**
 * @param {import('playwright').Page} page
 * @param {string} selector
 * @param {'top' | 'bottom'} edge
 */
async function scrollChat(page, selector, edge) {
  await page.evaluate(
    ({ selector: rootSelector, edge: which }) => {
      const node = document.querySelector(rootSelector)
      if (!(node instanceof HTMLElement)) {
        throw new Error(`chat-timeline: missing ${rootSelector}`)
      }
      const scrolls = (el) => {
        const y = getComputedStyle(el).overflowY
        return y === 'auto' || y === 'scroll'
      }
      let cur = node
      while (cur) {
        if (scrolls(cur)) {
          cur.scrollTop = which === 'top' ? 0 : cur.scrollHeight
          cur.dispatchEvent(new Event('scroll'))
          return
        }
        cur = cur.parentElement
      }
      throw new Error(`chat-timeline: ${rootSelector} has no scroller`)
    },
    { selector, edge },
  )
}

/**
 * Light-app studio: a late chat keeps a divider, and scrolling up reads
 * the previous segment on the same page.
 *
 * @param {'zh-CN' | 'en'} locale
 */
function chatTimelineFlow(locale) {
  const earlier = hostCopy(locale, 'chat.timeline.earlier')
  const olderLine = '测试更早一句'
  return {
    id: `chat-timeline-${locale}`,
    flowId: 'chat-timeline',
    title: locale === 'en' ? 'Continuous chat timeline' : '连续对话时间线',
    locale,
    auth: 'session',
    chapterTitles: {
      timeline: locale === 'en' ? 'Creation chat' : '创作对话',
    },
    stepMeta: [
      {
        stepId: 'divider',
        title: locale === 'en' ? 'Divider under the last reply' : '最后一条下面的分割线',
        chapterId: 'timeline',
      },
      {
        stepId: 'scroll-up',
        title: earlier,
        chapterId: 'timeline',
      },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await page.waitForFunction(
        () =>
          typeof window.__sepzokHostProbe?.seedChatTimeline === 'function' &&
          typeof window.__sepzokHostProbe?.openStudioEdit === 'function',
        null,
        { timeout: 30_000 },
      )
      const seeded = await page.evaluate(async () => {
        return window.__sepzokHostProbe.seedChatTimeline()
      })
      if (!seeded?.id) {
        throw new Error(`chat-timeline: seed failed ${JSON.stringify(seeded)}`)
      }
      const opened = await page.evaluate(async (appId) => {
        return window.__sepzokHostProbe.openStudioEdit(appId)
      }, seeded.id)
      if (!opened || opened.ok !== true) {
        throw new Error(`chat-timeline: openStudioEdit failed ${JSON.stringify(opened)}`)
      }
      await page
        .locator('.studio-create-sheet')
        .filter({ visible: true })
        .first()
        .waitFor({ state: 'visible', timeout: 30_000 })
      return { appId: seeded.id }
    },
    steps: {
      divider: defineActions([
        {
          actionId: 'tail',
          type: 'move',
          title: locale === 'en' ? 'Gap divider' : '间隔分割线',
          captureStill: true,
          run: async (page, session) => {
            const list = page
              .locator('.studio-simple-chat-list, .studio-im-transcript')
              .first()
            await list.waitFor({ state: 'visible', timeout: 15_000 })
            await scrollChat(
              page,
              '.studio-simple-chat-list, .studio-im-transcript',
              'bottom',
            )
            const tail = page.getByTestId('chat-segment-tail')
            await tail.waitFor({ state: 'visible', timeout: 15_000 })
            return session.docClick(page, tail, {
              click: false,
              label: 'segment-tail',
            })
          },
        },
      ]),
      'scroll-up': defineActions([
        {
          actionId: 'older',
          type: 'custom',
          title: earlier,
          captureStill: true,
          run: async (page, session) => {
            await scrollChat(
              page,
              '.studio-simple-chat-list, .studio-im-transcript',
              'top',
            )
            const older = page.getByText(olderLine, { exact: true })
            await older.first().waitFor({ state: 'visible', timeout: 15_000 })
            const earlierBtn = page.getByTestId('chat-timeline-earlier')
            await earlierBtn.waitFor({ state: 'visible', timeout: 10_000 })
            await session.docClick(page, earlierBtn, { waitVisible: true })
            await page
              .getByRole('dialog')
              .getByText(olderLine, { exact: true })
              .waitFor({ state: 'visible', timeout: 10_000 })
          },
        },
      ]),
    },
    async assert(page) {
      await page.getByText(olderLine, { exact: true }).first().waitFor({
        state: 'visible',
        timeout: 10_000,
      })
      const asks = await page
        .locator('.chat-timeline-segment')
        .locator('button')
        .count()
      if (asks > 0) {
        throw new Error('chat-timeline: older segment still has action buttons')
      }
    },
  }
}

module.exports = { chatTimelineFlow }
