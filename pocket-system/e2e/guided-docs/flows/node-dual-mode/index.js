// @ts-check
/**
 * Node dual-mode (对话 + 运行): operator chat authority is the mine peer node
 * (workspace host-rpc by bindKey). Topology A = phone→desk peer; B = desk→phone peer
 * (same contract, second peerOrigin). Formal surface: voice chat after scope open.
 * Probe mocks host-rpc only — does not invent a third chat bus.
 */
const { defineActions } = require('../_util.js')
const { gotoHost, waitDock } = require('../host.js')

const PEER_DESK = 'http://10.0.0.2:8791'
const PEER_PHONE = 'http://10.0.0.3:8791'
const BIND_KEY = 'sv:menu:act.docs'
const SPACE_ID = 'space-node-e2e'

/**
 * @param {'zh-CN' | 'en'} locale
 */
function nodeDualModeFlow(locale) {
  const title =
    locale === 'en' ? 'Node dual-mode chat authority' : '节点双模对话权威'
  return {
    id: `node-dual-mode-${locale}`,
    flowId: 'node-dual-mode',
    title,
    locale,
    auth: 'session',
    chapterTitles: {
      topoA: locale === 'en' ? 'Phone → desk node' : '手机 → 电脑节点',
      topoB: locale === 'en' ? 'Desk → phone node' : '电脑 → 手机节点',
    },
    stepMeta: [
      {
        stepId: 'topo-a-node-session',
        title:
          locale === 'en'
            ? 'Node session on desk peer'
            : '电脑节点上的会话',
        chapterId: 'topoA',
      },
      {
        stepId: 'topo-b-same-contract',
        title:
          locale === 'en'
            ? 'Same bindKey on phone peer'
            : '手机节点同一 bindKey',
        chapterId: 'topoB',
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
      return { origin: ctx.origin, locale }
    },
    steps: {
      'topo-a-node-session': defineActions([
        {
          actionId: 'open-node-chat-desk',
          type: 'custom',
          title:
            locale === 'en'
              ? 'Open scoped chat on desk node'
              : '打开电脑节点作用域对话',
          captureStill: true,
          run: async (page, session) => {
            await page.evaluate(
              async ({ peerOrigin, spaceId, bindKey }) => {
                const probe = window.__sepzokHostProbe
                await probe.nodeDualMode('clearRpcMock')
                const installed = await probe.nodeDualMode('installRpcMock', {
                  peerOrigin,
                  sessionId: 'node-sess-desk',
                  cwd: '/node/desk-cwd',
                })
                if (!installed.ok) {
                  throw new Error(`installRpcMock: ${installed.error}`)
                }
                const opened = await probe.nodeDualMode('openScopedChat', {
                  peerOrigin,
                  spaceId,
                  bindKey,
                  spacePath: '/node/desk-cwd',
                  title: 'Docs',
                })
                if (!opened.ok) {
                  throw new Error(`openScopedChat: ${opened.error}`)
                }
              },
              {
                peerOrigin: PEER_DESK,
                spaceId: SPACE_ID,
                bindKey: BIND_KEY,
              },
            )
            const thread = page.getByTestId('voice-chat-thread')
            await thread.waitFor({ state: 'visible', timeout: 15_000 })
            await page.waitForFunction(
              ({ bindKey, sessionId }) => {
                const el = document.querySelector(
                  '[data-testid="voice-chat-thread"]',
                )
                if (!el) return false
                return (
                  el.getAttribute('data-chat-authority') === 'node' &&
                  el.getAttribute('data-node-bind-key') === bindKey &&
                  el.getAttribute('data-node-session-id') === sessionId &&
                  el.getAttribute('data-node-cwd') === '/node/desk-cwd'
                )
              },
              { bindKey: BIND_KEY, sessionId: 'node-sess-desk' },
              { timeout: 10_000 },
            )
            const authority = await thread.getAttribute('data-chat-authority')
            if (authority !== 'node') {
              throw new Error(`expected node authority, got ${authority}`)
            }
            const localKey = await page.evaluate(() => {
              try {
                return localStorage.getItem('sepzok.voice.chat')
              } catch {
                return null
              }
            })
            // Negative: operator local voice store must not be the node session id.
            if (localKey && String(localKey).includes('node-sess-desk')) {
              throw new Error('local voice store must not hold node session id')
            }
            return session.docClick(page, thread, {
              click: false,
              label: 'node-chat-desk',
            })
          },
        },
      ]),
      'topo-b-same-contract': defineActions([
        {
          actionId: 'open-node-chat-phone-peer',
          type: 'custom',
          title:
            locale === 'en'
              ? 'Same contract on phone peer'
              : '手机节点同一合同',
          captureStill: true,
          run: async (page, session) => {
            await page.evaluate(
              async ({ peerOrigin, spaceId, bindKey }) => {
                const probe = window.__sepzokHostProbe
                await probe.nodeDualMode('clearRpcMock')
                const installed = await probe.nodeDualMode('installRpcMock', {
                  peerOrigin,
                  sessionId: 'node-sess-phone',
                  cwd: '/node/phone-cwd',
                })
                if (!installed.ok) {
                  throw new Error(`installRpcMock B: ${installed.error}`)
                }
                const opened = await probe.nodeDualMode('openScopedChat', {
                  peerOrigin,
                  spaceId,
                  bindKey,
                  spacePath: '/node/phone-cwd',
                  title: 'Docs',
                })
                if (!opened.ok) {
                  throw new Error(`openScopedChat B: ${opened.error}`)
                }
              },
              {
                peerOrigin: PEER_PHONE,
                spaceId: SPACE_ID,
                bindKey: BIND_KEY,
              },
            )
            const thread = page.getByTestId('voice-chat-thread')
            await thread.waitFor({ state: 'visible', timeout: 15_000 })
            await page.waitForFunction(
              ({ bindKey, sessionId }) => {
                const el = document.querySelector(
                  '[data-testid="voice-chat-thread"]',
                )
                if (!el) return false
                return (
                  el.getAttribute('data-chat-authority') === 'node' &&
                  el.getAttribute('data-node-bind-key') === bindKey &&
                  el.getAttribute('data-node-session-id') === sessionId &&
                  el.getAttribute('data-node-cwd') === '/node/phone-cwd'
                )
              },
              { bindKey: BIND_KEY, sessionId: 'node-sess-phone' },
              { timeout: 10_000 },
            )
            try {
              return await session.docClick(page, thread, {
                click: false,
                label: 'node-chat-phone-peer',
              })
            } finally {
              await page.evaluate(() => {
                window.__sepzokHostProbe?.nodeDualMode('clearRpcMock')
              })
            }
          },
        },
      ]),
    },
  }
}

module.exports = { nodeDualModeFlow }
