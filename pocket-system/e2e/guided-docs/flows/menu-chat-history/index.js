// @ts-check
const { hostCopy, assertKeyInBothLocales } = require('../../hostCopy.js')
const { defineActions } = require('../_util.js')
const { gotoHost, waitDock } = require('../host.js')

assertKeyInBothLocales('chat.timeline.earlier')
assertKeyInBothLocales('chat.timeline.readFailed')

const PEER = 'http://10.0.0.2:8791'
const BIND_KEY = 'sv:menu:act.docs'
const SPACE_ID = 'space-menu-history'

/**
 * @param {number} now
 */
function historyFixture(now) {
  const gap = 30 * 60 * 1000
  const olderAt = now - gap * 3
  const recentAt = now - gap - 20_000
  const older = [
    {
      id: 'old-0',
      role: 'user',
      content: '测试更早一句',
      createdAt: olderAt,
      segmentStart: true,
    },
    {
      id: 'old-1',
      role: 'assistant',
      content: '测试更早回答',
      createdAt: olderAt + 1000,
      segmentStart: false,
    },
  ]
  const recent = []
  for (let i = 0; i < 16; i += 1) {
    recent.push({
      id: `new-${i}`,
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: i % 2 === 0 ? `测试当前第${i}句` : `测试回答第${i}句`,
      createdAt: recentAt + i * 1000,
      segmentStart: i === 0,
    })
  }
  return { recent, older }
}

/**
 * Phone menu chat: one session, paged history, divider on the gap.
 *
 * @param {'zh-CN' | 'en'} locale
 */
function menuChatHistoryFlow(locale) {
  const earlier = hostCopy(locale, 'chat.timeline.earlier')
  return {
    id: `menu-chat-history-${locale}`,
    flowId: 'menu-chat-history',
    title: locale === 'en' ? 'Menu chat history' : '菜单对话历史',
    locale,
    auth: 'session',
    chapterTitles: {
      history: locale === 'en' ? 'Menu chat' : '菜单对话',
    },
    stepMeta: [
      {
        stepId: 'divider',
        title: locale === 'en' ? 'Gap divider' : '间隔分割线',
        chapterId: 'history',
      },
      {
        stepId: 'scroll-up',
        title: earlier,
        chapterId: 'history',
      },
    ],
    async prepareState(page, _session, ctx) {
      await gotoHost(page, ctx.origin, { locale, auth: 'session' })
      await waitDock(page, locale)
      await page.waitForFunction(
        () => typeof window.__sepzokHostProbe?.nodeDualMode === 'function',
        null,
        { timeout: 20_000 },
      )
      return {}
    },
    steps: {
      divider: defineActions([
        {
          actionId: 'open',
          type: 'custom',
          title: locale === 'en' ? 'Open menu chat' : '打开菜单对话',
          captureStill: true,
          run: async (page, session) => {
            const history = historyFixture(Date.now())
            await page.evaluate(
              async ({ peerOrigin, spaceId, bindKey, history: pages }) => {
                const probe = window.__sepzokHostProbe
                await probe.nodeDualMode('clearRpcMock')
                const installed = await probe.nodeDualMode('installRpcMock', {
                  peerOrigin,
                  sessionId: 'menu-sess-docs',
                  cwd: '/node/docs',
                  history: pages,
                })
                if (!installed.ok) {
                  throw new Error(`installRpcMock: ${installed.error}`)
                }
                const opened = await probe.nodeDualMode('openScopedChat', {
                  peerOrigin,
                  spaceId,
                  bindKey,
                  spacePath: '/node/docs',
                  title: '测试文档',
                })
                if (!opened.ok) {
                  throw new Error(`openScopedChat: ${opened.error}`)
                }
              },
              {
                peerOrigin: PEER,
                spaceId: SPACE_ID,
                bindKey: BIND_KEY,
                history,
              },
            )
            const thread = page.getByTestId('voice-chat-thread')
            await thread.waitFor({ state: 'visible', timeout: 15_000 })
            await page
              .getByTestId('voice-chat-segment')
              .first()
              .waitFor({ state: 'visible', timeout: 15_000 })
            await page.evaluate(() => {
              const el = document.querySelector(
                '[data-testid="voice-chat-thread"]',
              )
              if (el instanceof HTMLElement) el.scrollTop = el.scrollHeight
            })
            const tail = page.getByTestId('voice-chat-segment-tail')
            await tail.waitFor({ state: 'visible', timeout: 10_000 })
            return session.docClick(page, tail, {
              click: false,
              label: 'menu-segment-tail',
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
            await page.evaluate(() => {
              const el = document.querySelector(
                '[data-testid="voice-chat-thread"]',
              )
              if (!(el instanceof HTMLElement)) {
                throw new Error('menu-chat-history: thread missing')
              }
              el.scrollTop = 0
              el.dispatchEvent(new Event('scroll'))
            })
            const older = page.getByText('测试更早一句', { exact: true })
            await older.first().waitFor({ state: 'visible', timeout: 15_000 })
            const earlierBtn = page.getByTestId('voice-chat-earlier')
            await session.docClick(page, earlierBtn, { waitVisible: true })
            await page
              .getByRole('dialog')
              .getByText('测试更早一句', { exact: true })
              .waitFor({ state: 'visible', timeout: 10_000 })
          },
        },
      ]),
    },
    async assert(page) {
      const thread = page.getByTestId('voice-chat-thread')
      await thread.waitFor({ state: 'visible', timeout: 10_000 })
      const sessionId = await thread.getAttribute('data-node-session-id')
      if (sessionId !== 'menu-sess-docs') {
        throw new Error(`menu-chat-history: session changed to ${sessionId}`)
      }
      const stored = await page.evaluate(() => {
        const keys = []
        for (let i = 0; i < localStorage.length; i += 1) {
          const key = localStorage.key(i) || ''
          if (key.includes('sv:menu:')) keys.push(key)
        }
        return keys
      })
      if (stored.length) {
        throw new Error(`menu-chat-history: bindKey stored ${stored.join(',')}`)
      }
    },
  }
}

module.exports = { menuChatHistoryFlow }
