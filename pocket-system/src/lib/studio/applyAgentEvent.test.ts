import assert from 'node:assert/strict'
import { after, describe, it } from 'node:test'
import type { ChatMessage, PocketApp } from '../../types.ts'
import {
  getAgentLlmLiveKind,
  getAgentLlmLivePreview,
  setAgentLlmLivePreview,
} from '../agent/llmLivePreview.ts'
import { setLocaleForTests, t } from '../i18n/runtime.ts'
import {
  applyNativeSnapshotAsk,
  applyStudioAgentEvent,
  shouldSkipAppliedSeq,
  type ApplyStudioAgentEventPorts,
} from './applyAgentEvent.ts'
import { setReplayChatFacade } from './replayChatRegistry.ts'

after(() => {
  setLocaleForTests('zh-CN')
  setAgentLlmLivePreview('')
})

function app(partial: Partial<PocketApp> = {}): PocketApp {
  return {
    id: 'app_1',
    name: 'Demo',
    description: '',
    createdAt: 1,
    updatedAt: 1,
    files: { 'index.html': '<p>hi</p>' },
    entry: 'index.html',
    messages: [],
    ...partial,
  }
}

function ports(seed: PocketApp = app()) {
  let current = seed
  const persisted: PocketApp[] = []
  const transcript: ChatMessage[] = []
  let liveAsk: PocketApp['liveAsk'] = seed.liveAsk ?? null
  let awaitingUser = false
  const hud: string[] = []
  const preview: string[] = []
  const phases: string[] = []
  const p: ApplyStudioAgentEventPorts = {
    lastAppliedSeq: 0,
    getApp: () => current,
    commitApp: (next) => {
      current = next
    },
    persist: (next) => {
      persisted.push(next)
    },
    appendTranscript: (msg) => {
      transcript.push(msg)
      current = { ...current, messages: [...current.messages, msg] }
    },
    applyToolEndTranscript: (msg) => {
      transcript.push(msg)
    },
    setError: () => {},
    setHudPhase: (phase) => {
      phases.push(phase ?? '')
    },
    setLiveLlmPreview: (text) => {
      preview.push(text)
    },
    setLiveAsk: (ask) => {
      liveAsk = ask
    },
    setAwaitingUser: (next) => {
      awaitingUser = next
    },
    openAskPanel: () => {
      hud.push('ask-panel')
    },
    tr: t,
  }
  return {
    p,
    get current() {
      return current
    },
    persisted,
    transcript,
    get liveAsk() {
      return liveAsk
    },
    get awaitingUser() {
      return awaitingUser
    },
    preview,
    phases,
  }
}

describe('applyStudioAgentEvent', () => {
  it('skips seq at or before lastAppliedSeq', () => {
    assert.equal(shouldSkipAppliedSeq(3, 3), true)
    assert.equal(shouldSkipAppliedSeq(2, 3), true)
    assert.equal(shouldSkipAppliedSeq(4, 3), false)
    assert.equal(shouldSkipAppliedSeq(undefined, 3), false)
    const ctx = ports()
    ctx.p.lastAppliedSeq = 5
    const applied = applyStudioAgentEvent(
      { type: 'live_ask', seq: 4, question: '先做列表？', options: ['列表', '设置'] },
      ctx.p,
    )
    assert.equal(applied, false)
    assert.equal(ctx.persisted.length, 0)
    assert.equal(ctx.transcript.length, 0)
  })

  it('persists liveAsk and appends an ask bubble', () => {
    const ctx = ports()
    const appliedSeqs: number[] = []
    ctx.p.onAppliedSeq = (seq) => appliedSeqs.push(seq)
    applyStudioAgentEvent(
      {
        type: 'live_ask',
        seq: 8,
        question: '先做哪块？',
        options: ['列表', '设置'],
        purpose: 'plan',
      },
      ctx.p,
    )
    assert.equal(ctx.liveAsk?.question, '先做哪块？')
    assert.equal(ctx.current.liveAsk?.question, '先做哪块？')
    assert.ok(ctx.persisted.some((row) => row.liveAsk?.question === '先做哪块？'))
    assert.ok(
      ctx.transcript.some(
        (m) => m.kind === 'ask' && m.content === '先做哪块？',
      ),
    )
    assert.deepEqual(appliedSeqs, [8])
  })

  it('needs_input restores question options and pendingAsk', () => {
    const ctx = ports()
    applyStudioAgentEvent(
      {
        type: 'needs_input',
        seq: 9,
        question: '版面可以吗？',
        options: ['可以', '再改'],
        purpose: 'feedback',
        optionActions: ['studio.app.make', 'studio.ask.dismiss'],
      },
      ctx.p,
    )
    assert.equal(ctx.awaitingUser, true)
    assert.equal(ctx.current.pendingAsk?.question, '版面可以吗？')
    assert.deepEqual(ctx.current.pendingAsk?.options, ['可以', '再改'])
    assert.deepEqual(ctx.current.pendingAsk?.optionActions, [
      'studio.app.make',
      'studio.ask.dismiss',
    ])
    assert.equal(ctx.current.pendingAsk?.purpose, 'feedback')
    assert.equal(ctx.current.liveAsk, null)
    assert.ok(ctx.persisted.some((row) => row.pendingAsk?.question === '版面可以吗？'))
    assert.ok(
      ctx.transcript.some((m) => m.kind === 'ask' && m.content === '版面可以吗？'),
    )
    assert.ok(ctx.transcript.some((m) => m.kind === 'status'))
  })

  it('keeps the agent question instead of rewriting it into a host layout ask', () => {
    setLocaleForTests('en')
    const ctx = ports()
    applyStudioAgentEvent(
      {
        type: 'needs_input',
        seq: 10,
        question: '先看看这一版版面，还要改什么？',
        purpose: 'feedback',
      },
      ctx.p,
    )
    assert.equal(
      ctx.current.pendingAsk?.question,
      '先看看这一版版面，还要改什么？',
    )
    assert.ok(
      ctx.transcript.some(
        (m) => m.kind === 'ask' && m.content === '先看看这一版版面，还要改什么？',
      ),
    )
    applyStudioAgentEvent(
      {
        type: 'needs_input',
        seq: 11,
        question: '红还是蓝？',
        purpose: 'choice',
      },
      ctx.p,
    )
    assert.equal(ctx.current.pendingAsk?.question, '红还是蓝？')
    setLocaleForTests('zh-CN')
  })

  it('does not flash wait copy when the next turn starts', () => {
    setAgentLlmLivePreview('')
    const ctx = ports()
    applyStudioAgentEvent({ type: 'turn', turn: 3 }, ctx.p)
    assert.deepEqual(ctx.phases, [])
    assert.deepEqual(ctx.preview, [])
    assert.equal(getAgentLlmLivePreview(), '')
    assert.equal(getAgentLlmLiveKind(), '')
    assert.equal(ctx.transcript.length, 0)
  })

  it('marks streamed reasoning so the process list can show it before the turn ends', () => {
    setAgentLlmLivePreview('')
    const ctx = ports()
    applyStudioAgentEvent(
      { type: 'llm_live', liveKind: 'thinking', text: '先改样式' },
      ctx.p,
    )
    assert.equal(getAgentLlmLivePreview(), '先改样式')
    assert.equal(getAgentLlmLiveKind(), 'thinking')
    assert.equal(ctx.transcript.length, 0)
    applyStudioAgentEvent({ type: 'thinking', text: '先改样式' }, ctx.p)
    assert.equal(getAgentLlmLivePreview(), '')
    assert.equal(getAgentLlmLiveKind(), '')
    assert.equal(
      ctx.transcript.filter((m) => m.kind === 'thinking').length,
      1,
    )
  })

  it('does not treat llm_live-only as a completed catch-up', () => {
    setAgentLlmLivePreview('')
    const ctx = ports()
    applyStudioAgentEvent({ type: 'llm_live', text: '正在想' }, ctx.p)
    assert.deepEqual(ctx.preview, ['正在想'])
    assert.equal(getAgentLlmLivePreview(), '正在想')
    assert.equal(ctx.current.liveAsk, undefined)
    assert.equal(ctx.current.pendingAsk, undefined)
    assert.equal(ctx.transcript.length, 0)
    assert.equal(ctx.persisted.length, 0)
    applyStudioAgentEvent(
      {
        type: 'live_ask',
        question: '先做哪块？',
        options: ['A', 'B'],
      },
      ctx.p,
    )
    assert.ok(ctx.persisted.some((row) => row.liveAsk?.question === '先做哪块？'))
    assert.ok(ctx.transcript.some((m) => m.kind === 'ask'))
  })

  it('clears the shared preview store when thinking commits', () => {
    setAgentLlmLivePreview('流式字')
    const ctx = ports()
    applyStudioAgentEvent({ type: 'thinking', text: '想完了' }, ctx.p)
    assert.equal(getAgentLlmLivePreview(), '')
    assert.ok(ctx.transcript.some((m) => m.kind === 'thinking' && m.content === '想完了'))
  })

  it('suppresses generic replay toast for scripted tool gate noise', () => {
    setReplayChatFacade(
      {
        chatCompletions: async () => ({
          status: 200,
          text: '{"choices":[]}',
        }),
      },
      true,
      { kind: 'app', appId: 'app_1' },
    )
    const ctx = ports()
    const shown: string[] = []
    ctx.p.setError = (msg) => {
      shown.push(msg)
    }
    applyStudioAgentEvent(
      {
        type: 'error',
        text: '非法路径：空路径。请先 list_files，再传入已有相对路径（如 index.html）。',
      },
      ctx.p,
    )
    assert.equal(shown.length, 0)
    assert.equal(ctx.transcript.length, 0)
    setReplayChatFacade(null, false)
  })

  it('surfaces a soft fail hint with technical detail, not chat', () => {
    const ctx = ports()
    const shown: string[] = []
    const details: Array<string | undefined> = []
    ctx.p.setError = (msg, detail) => {
      shown.push(msg)
      details.push(detail)
    }
    applyStudioAgentEvent(
      {
        type: 'error',
        text: 'TypeError: x is not a function',
      },
      ctx.p,
    )
    const hint = ctx.transcript.find((m) => m.kind === 'hint')
    assert.ok(hint)
    assert.match(hint!.content, /操作失败|Something went wrong/)
    assert.equal(hint!.kind, 'hint')
    assert.match(hint!.detail || '', /TypeError/)
    assert.notEqual(hint!.detail, hint!.content)
    assert.equal(ctx.transcript.some((m) => m.kind === 'chat'), false)
    assert.match(shown[0] || '', /操作失败|Something went wrong/)
    assert.match(details[0] || '', /TypeError/)
  })

  it('forwards dirty tool_end files to onToolEnd without replacing the app tree', () => {
    const ctx = ports(
      app({ files: { 'index.html': '<p>keep</p>', 'b.js': 'bbb' } }),
    )
    const seen: Array<{ files?: Record<string, string> }> = []
    ctx.p.onToolEnd = (event) => {
      seen.push({ files: event.files })
    }
    applyStudioAgentEvent(
      {
        type: 'tool_end',
        toolName: 'write_file',
        files: { 'a.js': 'aaa' },
      },
      ctx.p,
    )
    assert.deepEqual(seen, [{ files: { 'a.js': 'aaa' } }])
    assert.deepEqual(ctx.current.files, {
      'index.html': '<p>keep</p>',
      'b.js': 'bbb',
    })
  })

  it('calls onHeapCompact and writes no transcript', () => {
    const ctx = ports()
    let compact = 0
    ctx.p.onHeapCompact = () => {
      compact += 1
    }
    applyStudioAgentEvent({ type: 'studio_heap_compact', used: 80, max: 100 }, ctx.p)
    assert.equal(compact, 1)
    assert.equal(ctx.transcript.length, 0)
    assert.equal(ctx.persisted.length, 0)
  })

  it('done writes finish summary as chat instead of wrap-up status', () => {
    const ctx = ports()
    applyStudioAgentEvent(
      { type: 'done', text: '已经加上本月合计。' },
      ctx.p,
    )
    assert.equal(ctx.transcript.length, 1)
    assert.equal(ctx.transcript[0]?.role, 'assistant')
    assert.equal(ctx.transcript[0]?.kind, 'chat')
    assert.equal(ctx.transcript[0]?.content, '已经加上本月合计。')
    assert.equal(
      ctx.transcript.some((m) => m.kind === 'status'),
      false,
    )
  })

  it('done attaches nextSteps to the chat assistant row', () => {
    const ctx = ports()
    applyStudioAgentEvent(
      {
        type: 'done',
        text: '已经加上本月合计。',
        nextSteps: ['改一下配色'],
      },
      ctx.p,
    )
    assert.deepEqual(ctx.transcript[0]?.nextSteps, ['改一下配色'])
  })

  it('done without summary keeps the generic wrap-up status', () => {
    const ctx = ports()
    applyStudioAgentEvent({ type: 'done' }, ctx.p)
    assert.equal(ctx.transcript.length, 1)
    assert.equal(ctx.transcript[0]?.kind, 'status')
    assert.equal(ctx.transcript[0]?.content, t('studio.status.agentDone'))
  })

  it('done promotes a matching assistant burst to chat', () => {
    const ctx = ports(
      app({
        messages: [
          {
            id: 'a1',
            role: 'assistant',
            content: '已经加上本月合计。',
            createdAt: 1,
            kind: 'assistant',
          },
        ],
      }),
    )
    applyStudioAgentEvent(
      { type: 'done', text: '已经加上本月合计。' },
      ctx.p,
    )
    assert.equal(ctx.transcript.length, 0)
    assert.equal(ctx.current.messages.length, 1)
    assert.equal(ctx.current.messages[0]?.kind, 'chat')
    assert.equal(ctx.persisted.at(-1)?.messages[0]?.kind, 'chat')
  })

  it('done does not duplicate an already-written assistant summary', () => {
    const ctx = ports(
      app({
        messages: [
          {
            id: 'a1',
            role: 'assistant',
            content: '已经加上本月合计。',
            createdAt: 1,
            kind: 'chat',
          },
        ],
      }),
    )
    applyStudioAgentEvent(
      { type: 'done', text: '已经加上本月合计。' },
      ctx.p,
    )
    assert.equal(ctx.transcript.length, 0)
    assert.equal(ctx.current.messages.length, 1)
  })

  it('done after an idea card keeps wrap-up and does not restate the title', () => {
    const idea: ChatMessage = {
      id: 'idea_1',
      role: 'assistant',
      content:
        '呼吸节奏计时\n选择舒缓、专注或提神三种节奏。应用用呼吸圈动画和提示音带你跟随吸气、屏息、呼气，时长自动累计，全部在本地运行。',
      createdAt: 1,
      kind: 'idea',
    }
    const ctx = ports(
      app({
        messages: [
          {
            id: 'u1',
            role: 'user',
            content: '换个点子',
            createdAt: 1,
            kind: 'chat',
          },
          idea,
        ],
      }),
    )
    applyStudioAgentEvent(
      {
        type: 'done',
        text: [
          '给你换了一条：',
          '**呼吸节奏计时** — 选舒缓/专注/提神三种节奏，跟着呼吸圈动画和提示音做吸气、屏息、呼气，时长自动累计。',
          '还是计时类工具，但比单纯倒计时更有陪伴感。要这条的话说一声，我就按它重写计划；想再换一条也行。',
        ].join('\n'),
      },
      ctx.p,
    )
    assert.equal(ctx.transcript.length, 1)
    assert.equal(ctx.transcript[0]?.kind, 'chat')
    assert.match(ctx.transcript[0]?.content || '', /还是计时类工具/)
    assert.doesNotMatch(ctx.transcript[0]?.content || '', /呼吸节奏计时/)
  })

  it('done after an idea card skips a summary that only restates the card', () => {
    const idea: ChatMessage = {
      id: 'idea_1',
      role: 'assistant',
      content: '呼吸节奏计时\n选择舒缓、专注或提神三种节奏。',
      createdAt: 1,
      kind: 'idea',
    }
    const ctx = ports(
      app({
        messages: [
          {
            id: 'u1',
            role: 'user',
            content: '换个点子',
            createdAt: 1,
            kind: 'chat',
          },
          idea,
        ],
      }),
    )
    applyStudioAgentEvent(
      { type: 'done', text: '**呼吸节奏计时**\n选择舒缓、专注或提神三种节奏。' },
      ctx.p,
    )
    assert.equal(ctx.transcript.length, 0)
    assert.equal(ctx.current.messages.length, 2)
  })

  it('skips need_file without user-facing copy', () => {
    const ctx = ports()
    applyStudioAgentEvent({ type: 'need_file', path: 'index.html' }, ctx.p)
    assert.equal(ctx.transcript.length, 0)
    assert.equal(ctx.persisted.length, 0)
  })

  it('shows tool progress as live text with a file role, not the path', () => {
    setAgentLlmLivePreview('')
    const ctx = ports()
    applyStudioAgentEvent(
      {
        type: 'tool_start',
        toolName: 'write_file',
        toolArgs: '{"path":"index.html"}',
      },
      ctx.p,
    )
    assert.equal(getAgentLlmLivePreview(), '正在编写页面框架')
    assert.equal(getAgentLlmLiveKind(), 'text')
    assert.equal(ctx.preview[ctx.preview.length - 1], '正在编写页面框架')
    assert.equal(ctx.transcript[0]?.kind, 'tool')
    assert.equal(ctx.transcript[0]?.content, '正在编写页面框架')
    assert.match(ctx.transcript[0]?.detail || '', /index\.html/)
    applyStudioAgentEvent(
      {
        type: 'tool_end',
        toolName: 'write_file',
        toolResult: 'ok',
        toolArgs: '{"path":"index.html"}',
      },
      ctx.p,
    )
    assert.equal(getAgentLlmLivePreview(), '已编写页面框架')
    assert.equal(getAgentLlmLiveKind(), 'text')
  })
})

describe('applyNativeSnapshotAsk', () => {
  it('hydrates pendingAsk from status without only flipping awaitingUser', () => {
    const ctx = ports()
    applyNativeSnapshotAsk(
      {
        pendingAsk: {
          question: '版面可以吗？',
          options: ['可以', '再改'],
          purpose: 'feedback',
          askedAt: 10,
        },
      },
      ctx.p,
    )
    assert.equal(ctx.awaitingUser, true)
    assert.equal(ctx.current.pendingAsk?.question, '版面可以吗？')
    assert.deepEqual(ctx.current.pendingAsk?.options, ['可以', '再改'])
    assert.ok(ctx.persisted.some((row) => row.pendingAsk?.question === '版面可以吗？'))
  })

  it('does not rehydrate pendingAsk after resume while phase is running', () => {
    const ctx = ports(
      app({
        pendingAsk: null,
        messages: [
          {
            id: 'a1',
            role: 'assistant',
            content: '版面可以吗？',
            createdAt: 1,
            kind: 'ask',
            askOptions: ['可以', '再改'],
          },
          {
            id: 'u1',
            role: 'user',
            content: '可以',
            createdAt: 2,
          },
        ],
      }),
    )
    applyNativeSnapshotAsk(
      {
        phase: 'running',
        pendingAsk: {
          question: '版面可以吗？',
          options: ['可以', '再改'],
          purpose: 'feedback',
          askedAt: 10,
        },
      },
      ctx.p,
    )
    assert.equal(ctx.awaitingUser, false)
    assert.equal(ctx.current.pendingAsk, null)
  })
})
