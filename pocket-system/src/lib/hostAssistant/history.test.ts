import assert from 'node:assert/strict'
import { afterEach, before, describe, it } from 'node:test'
import type { ChatMessage } from '../../types.ts'
import { resolveHostVoiceChatRoute, isOfficialChatReady, chatNetworkSettings } from '../voiceChat/route.ts'
import { isPointsUnavailableError } from '../cloud/pointsSpendGuard.ts'
import { saveCachedCloudAccount, setCloudSessionToken } from '../cloud/prefs.ts'
import { t } from '../i18n/runtime.ts'
import {
  appendVoiceChatAssistant,
  loadVoiceChatMessages,
  resetVoiceChatForTests,
} from '../voiceChat/store.ts'
import {
  buildVoiceChatMessages,
  voiceChatTurnsFromMessages,
  type VoiceChatTurn,
} from '../voiceChat/reply.ts'
import {
  resetHostAssistantActionsForTests,
  registerHostAssistantActions,
} from './actions.ts'
import {
  claimsCreateEntryDone,
  expandHostAssistantHistory,
  hostActionsToRemember,
  isDidNotEnterComplaint,
  userWantsCreate,
  type HostChatActionRecord,
} from './history.ts'
import { runHostAssistant } from './run.ts'

const memory = new Map<string, string>()

before(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      get length() {
        return memory.size
      },
      clear: () => memory.clear(),
      getItem: (key: string) => (memory.has(key) ? memory.get(key)! : null),
      key: (index: number) => [...memory.keys()][index] ?? null,
      removeItem: (key: string) => void memory.delete(key),
      setItem: (key: string, value: string) => void memory.set(key, String(value)),
    } satisfies Storage,
    configurable: true,
    writable: true,
  })
})

afterEach(() => {
  memory.clear()
  resetVoiceChatForTests()
  resetHostAssistantActionsForTests()
  setCloudSessionToken(null)
})

const navigateRecord: HostChatActionRecord = {
  tool: 'navigate_host',
  destination: 'create',
  seedDraft: '做一个成语学习应用',
}

describe('host assistant history replay', () => {
  it('replays a stored navigate call beside the assistant sentence', () => {
    const messages = expandHostAssistantHistory([
      { role: 'user', content: '做一个成语学习应用' },
      {
        role: 'assistant',
        content: '已进入「创建」',
        hostActions: [navigateRecord, { tool: 'list_apps', count: 4 }],
      },
      { role: 'user', content: '再加一个例句' },
    ])
    const assistant = messages[1]
    assert.equal(assistant?.role, 'assistant')
    assert.equal(assistant && 'tool_calls' in assistant ? assistant.tool_calls?.length : 0, 1)
    const call = assistant && 'tool_calls' in assistant ? assistant.tool_calls?.[0] : undefined
    assert.equal(call?.function.name, 'navigate_host')
    assert.match(call?.function.arguments ?? '', /做一个成语学习应用/)
    assert.equal(messages[2]?.role, 'tool')
    assert.equal(messages[3]?.role, 'user')
    assert.match(String(messages[2] && 'content' in messages[2] ? messages[2].content : ''), /"ok":true/)
  })

  it('leaves a text-only assistant turn as text', () => {
    const messages = expandHostAssistantHistory([
      { role: 'assistant', content: '已进入「创建」' },
    ])
    assert.equal(messages.length, 1)
    assert.equal('tool_calls' in messages[0]!, false)
  })

  it('drops incomplete stored actions before they become tool calls', () => {
    const turns = voiceChatTurnsFromMessages([
      {
        id: '1',
        role: 'assistant',
        content: '已进入「创建」',
        createdAt: 1,
        hostActions: [{ tool: 'navigate_host' }, { tool: 'rm' }],
      } as ChatMessage,
    ])
    assert.equal(turns[0]?.hostActions, undefined)
    assert.equal(expandHostAssistantHistory(turns).length, 1)
  })

  it('remembers leaving tools and persists them on the bubble', () => {
    const kept = hostActionsToRemember([
      { tool: 'list_apps', count: 2 },
      navigateRecord,
      { tool: 'get_account_quota' },
    ])
    assert.deepEqual(kept, [navigateRecord])
    appendVoiceChatAssistant('已进入「创建」', undefined, kept)
    const loaded = loadVoiceChatMessages()
    assert.deepEqual(loaded[0]?.hostActions, [navigateRecord])
    const turns = voiceChatTurnsFromMessages(loaded)
    assert.deepEqual(turns[0]?.hostActions, [navigateRecord])
  })

  it('on-device history stays plain text even when actions were stored', () => {
    const messages = buildVoiceChatMessages(
      [
        {
          role: 'assistant',
          content: '已进入「创建」',
          hostActions: [navigateRecord],
        },
      ],
      'ondevice',
    )
    assert.equal(messages[1]?.content, '已进入「创建」')
    assert.equal('tool_calls' in (messages[1] ?? {}), false)
  })
})

describe('create entry claim', () => {
  it('matches a completed create entry and not a nearby name or a question', () => {
    assert.equal(claimsCreateEntryDone('已进入「创建」，描述框里填好了。'), true)
    assert.equal(claimsCreateEntryDone('已重新进入「创建」'), true)
    assert.equal(claimsCreateEntryDone('描述框里是「做一个简单的你好页面」。'), true)
    assert.equal(claimsCreateEntryDone('已进入「创建灵感」'), false)
    assert.equal(claimsCreateEntryDone('已进入创建灵感再改'), false)
    assert.equal(claimsCreateEntryDone('已进入「设置」'), false)
    assert.equal(claimsCreateEntryDone('可以进入「创建」补充描述'), false)
    assert.equal(claimsCreateEntryDone('如果已经进入「创建」会怎样？'), false)
    assert.equal(claimsCreateEntryDone('如果描述框里是空的，再发一次'), false)
    assert.equal(claimsCreateEntryDone('Opened Create.'), true)
    assert.equal(claimsCreateEntryDone('If I have entered Create, what happens?'), false)
    assert.equal(userWantsCreate('做一个简单的你好页面'), true)
    assert.equal(userWantsCreate('做个你好页面'), true)
    assert.equal(userWantsCreate('make a hello page'), true)
    assert.equal(userWantsCreate('打开设置'), false)
    assert.equal(userWantsCreate('设置里怎么创建账号'), false)
    assert.equal(userWantsCreate('create an account'), false)
    assert.equal(userWantsCreate('我昨天做了饭'), false)
    assert.equal(isDidNotEnterComplaint('没进入'), true)
    assert.equal(isDidNotEnterComplaint('还是没打开'), true)
    assert.equal(isDidNotEnterComplaint("didn't enter"), true)
    assert.equal(isDidNotEnterComplaint('not interested'), false)
    assert.equal(isDidNotEnterComplaint('做一个简单的你好页面'), false)
  })
})

describe('host assistant network billing', () => {
  const turns: VoiceChatTurn[] = [{ role: 'user', content: 'Hello' }]
  const own = chatNetworkSettings({
    aiTransport: 'byok',
    providers: [{
      id: 'custom', kind: 'chat_completions', apiKey: 'test',
      baseUrl: 'https://example.invalid/v1', models: [{ id: 'sample' }],
    }],
  } as never, false, false)

  it('does not route a saved provider with a missing key', () => {
    const missing = { ...own, providers: own.providers?.map(p => ({ ...p, apiKey: '' })) }
    assert.equal(isOfficialChatReady(missing), false)
  })

  it('keeps own chat available with no official points and respects local pinning', () => {
    setCloudSessionToken('tok')
    saveCachedCloudAccount({ id: 'sample', email: 'test@example.invalid', quotaRemaining: 0 } as never)
    memory.set('sepzok.cloud.preferOfficial.v1', '0')
    memory.set('sepzok.settings.v1', JSON.stringify(own))
    assert.equal(resolveHostVoiceChatRoute({ ready: false }), 'official')
    assert.equal(resolveHostVoiceChatRoute({ ready: true, pinLocal: true }), 'ondevice')
  })

  for (const loggedIn of [false, true]) {
    it(`allows own chat and blocks official chat when ${loggedIn ? 'exhausted' : 'signed out'}`, async () => {
      if (loggedIn) {
        setCloudSessionToken('tok')
        saveCachedCloudAccount({ id: 'sample', email: 'test@example.invalid', quotaRemaining: 0 } as never)
      }
      let calls = 0
      const complete = async () => {
        calls++
        return { message: { role: 'assistant' as const, content: 'Hello' } }
      }
      assert.equal(own.model, 'sample')
      await runHostAssistant({ turns, settings: own, complete })
      assert.equal(calls, 1)
      const official = chatNetworkSettings({} as never, true, true)
      await assert.rejects(runHostAssistant({ turns, settings: official, complete }), isPointsUnavailableError)
      assert.equal(calls, 1)
    })
  }
})

describe('runHostAssistant create repair', () => {
  function installNavigate() {
    const calls: Array<{ kind: string; seedDraft?: string }> = []
    registerHostAssistantActions({
      openApp: () => {},
      editApp: () => {},
      organizeApps: () => {},
      navigate: (target) => {
        calls.push({
          kind: target.kind,
          ...(target.kind === 'create' && target.seedDraft
            ? { seedDraft: target.seedDraft }
            : {}),
        })
      },
      listApps: () => [],
      proposeAppMutations: () => {},
    })
    setCloudSessionToken('tok')
    return calls
  }

  async function reply(
    turns: VoiceChatTurn[],
    content: string,
  ) {
    return runHostAssistant({
      turns,
      complete: async () => ({
        message: { role: 'assistant', content },
      }),
    })
  }

  it('opens create when the reply claims entry but called no tool', async () => {
    const calls = installNavigate()
    const result = await reply(
      [{ role: 'user', content: '做一个简单的你好页面' }],
      '已进入「创建」，描述框里填好了「做一个简单的你好页面」。',
    )
    assert.deepEqual(calls, [
      { kind: 'create', seedDraft: '做一个简单的你好页面' },
    ])
    assert.equal(result.executedActions.at(-1)?.tool, 'navigate_host')
    assert.match(result.assistantText, /已进入「创建」/)
  })

  it('uses the earlier create sentence when the user says the page did not change', async () => {
    const calls = installNavigate()
    const result = await reply(
      [
        { role: 'user', content: '做一个简单的你好页面' },
        { role: 'assistant', content: '已进入「创建」' },
        { role: 'user', content: '没进入' },
      ],
      '请再点一次底栏「创建」。',
    )
    assert.deepEqual(calls, [
      { kind: 'create', seedDraft: '做一个简单的你好页面' },
    ])
    assert.equal(result.assistantText, t('voiceChat.reply.openedCreate'))
    assert.doesNotMatch(result.assistantText, /没进入/)
  })

  it('does not open create for a clarifying reply or a settings claim', async () => {
    const calls = installNavigate()
    await reply(
      [{ role: 'user', content: '做一个简单的你好页面' }],
      '先说一下页面上要几个按钮。',
    )
    await reply([{ role: 'user', content: '你好' }], '在的')
    await reply(
      [{ role: 'user', content: '打开设置' }],
      '已进入「创建」',
    )
    assert.deepEqual(calls, [])
  })

  it('does not navigate a second time when the model already called the tool', async () => {
    const calls = installNavigate()
    let round = 0
    const result = await runHostAssistant({
      turns: [{ role: 'user', content: '做一个简单的你好页面' }],
      complete: async () => {
        round += 1
        if (round === 1) {
          return {
            message: {
              role: 'assistant',
              content: '已进入「创建」',
              tool_calls: [
                {
                  id: 'call-1',
                  type: 'function',
                  function: {
                    name: 'navigate_host',
                    arguments: JSON.stringify({
                      destination: 'create',
                      seedDraft: '做一个简单的你好页面',
                    }),
                  },
                },
              ],
            },
          }
        }
        return { message: { role: 'assistant', content: '已进入「创建」' } }
      },
    })
    assert.equal(calls.length, 1)
    assert.equal(result.executedActions.filter((action) => action.tool === 'navigate_host').length, 1)
  })

  it('replays the previous navigate call into the next model request', async () => {
    installNavigate()
    await runHostAssistant({
      turns: [
        { role: 'user', content: '做一个成语学习应用' },
        {
          role: 'assistant',
          content: '已进入「创建」',
          hostActions: [navigateRecord],
        },
        { role: 'user', content: '做一个简单的你好页面' },
      ],
      complete: async ({ messages }) => {
        const withCalls = messages.filter(
          (row) =>
            row.role === 'assistant' &&
            'tool_calls' in row &&
            (row.tool_calls?.length ?? 0) > 0,
        )
        assert.equal(withCalls.length, 1)
        const call = withCalls[0] && 'tool_calls' in withCalls[0]
          ? withCalls[0].tool_calls?.[0]
          : undefined
        assert.equal(call?.function.name, 'navigate_host')
        assert.match(call?.function.arguments ?? '', /做一个成语学习应用/)
        const toolRow = messages.find((row) => row.role === 'tool')
        assert.match(String(toolRow && 'content' in toolRow ? toolRow.content : ''), /"ok":true/)
        return {
          message: {
            role: 'assistant',
            content: '已进入「创建」，描述框里填了「做一个简单的你好页面」。',
          },
        }
      },
    })
  })

  it('replaces a false entry sentence when create cannot be opened', async () => {
    setCloudSessionToken('tok')
    const result = await reply(
      [{ role: 'user', content: '做一个简单的你好页面' }],
      '已进入「创建」',
    )
    assert.equal(result.assistantText, '宿主操作未就绪，请稍后再试或手动点击界面。')
    assert.equal(result.executedActions.length, 0)
  })

  it('ask_user stops leaving tools in the same turn and returns ask instead of nextSteps', async () => {
    const calls = installNavigate()
    const result = await runHostAssistant({
      turns: [{ role: 'user', content: '修改简单时钟' }],
      complete: async () => ({
        message: {
          role: 'assistant',
          content: '',
          tool_calls: [
            {
              id: 'call-nav',
              type: 'function',
              function: {
                name: 'navigate_host',
                arguments: JSON.stringify({ destination: 'create', seedDraft: '简单时钟' }),
              },
            },
            {
              id: 'call-ask',
              type: 'function',
              function: {
                name: 'ask_user',
                arguments: JSON.stringify({
                  question: '要修改「组间休息」，还是新建一个简单时钟？',
                  options: ['修改「组间休息」', '新建一个简单时钟'],
                }),
              },
            },
          ],
        },
      }),
    })
    assert.deepEqual(calls, [])
    assert.equal(result.executedActions.length, 0)
    assert.equal(result.nextSteps, undefined)
    assert.deepEqual(result.ask, {
      question: '要修改「组间休息」，还是新建一个简单时钟？',
      options: ['修改「组间休息」', '新建一个简单时钟'],
    })
    assert.equal(result.assistantText, '要修改「组间休息」，还是新建一个简单时钟？')
  })
})
