import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { setLocaleForTests } from './i18n/runtime.ts'
import {
  OFFICIAL_HARNESS_IDS,
  resetStudioHarnessPrefsForTests,
  setMinicpmShortCtxFlag,
} from './agent/harnessPacks/index.ts'
import type { StudioHarnessPack } from './agent/harnessPacks/types.ts'
import {
  abortStudioAgentNative,
  followStudioAgentNative,
  injectStudioAgentLive,
  isStudioAgentNativeAvailable,
  latestAskFromEvents,
  latestCreatePlanFromEvents,
  parseNativeAppIcon,
  parseNativeCreatePlan,
  parseNativeRequestedCapabilities,
  resolveNativeSnapshotAsk,
  runStudioAgentNative,
  studioAgentPreviewCapture,
  STUDIO_AGENT_NATIVE_EVENT,
  STUDIO_NATIVE_FOLLOW_STATUS_MS,
  subscribeStudioAgentNative,
} from './studioAgentNative.ts'
import { LIGHT_APP_CONSTRAINT } from './createGuide/catalog.ts'
import { readLlmUserTurn, resetLlmUserTurnForTests } from './llm/llmUserTurn.ts'

afterEach(() => {
  resetLlmUserTurnForTests()
  resetStudioHarnessPrefsForTests()
  setLocaleForTests('zh-CN')
  delete (globalThis as { window?: unknown }).window
  ;(globalThis as { location?: unknown }).location = { hostname: 'localhost' }
})

function ensureDesktopLocation() {
  ;(globalThis as { location: { hostname: string } }).location = {
    hostname: 'localhost',
  }
}

function installAndroidBridge(
  rpc: (this: unknown, ...args: unknown[]) => string,
) {
  ;(globalThis as { location: { hostname: string } }).location = {
    hostname: 'appassets.androidplatform.net',
  }
  const bridge = {
    studioAgentRpc: function studioAgentRpc(
      this: unknown,
      ...args: unknown[]
    ) {
      if (this !== bridge) {
        throw new Error(
          "Java bridge method can't be invoked on a non-injected object",
        )
      }
      return rpc.apply(this, args)
    },
  }
  const events = new EventTarget()
  ;(globalThis as { window: unknown }).window = {
    __sepzokHostBridgeToken: 'host-token',
    SepzokAndroid: bridge,
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
    dispatchEvent: events.dispatchEvent.bind(events),
  }
  return bridge
}

const pack: StudioHarnessPack = {
  format: 'sepzap-studio-harness',
  version: 1,
  id: 'community.mini',
  title: '短页',
  domain: 'app',
  workspace: 'light-app',
  systemPrompt: '只做轻应用。',
  tools: ['write_file', 'check_preview', 'ask_user', 'finish'],
  loop: { requirePreview: true, requireTests: 'never', skipEndCheck: true },
}

describe('studioAgentNative', () => {
  it('is unavailable on desktop', () => {
    ensureDesktopLocation()
    assert.equal(isStudioAgentNativeAvailable(), false)
  })

  it('injectLive posts the supplement without abort', () => {
    const methods: string[] = []
    let posted: Record<string, unknown> | null = null
    installAndroidBridge((_token, method, bodyJson) => {
      methods.push(String(method))
      if (method === 'injectLive') {
        posted = JSON.parse(String(bodyJson || '{}')) as Record<string, unknown>
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { runId: 'run-1', queued: true },
        })
      }
      return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
    })
    assert.equal(isStudioAgentNativeAvailable(), true)
    injectStudioAgentLive('run-1', '再大一点')
    assert.deepEqual(methods, ['injectLive'])
    assert.deepEqual(posted, { runId: 'run-1', text: '再大一点' })
    assert.equal(methods.includes('abort'), false)
  })

  it('throws when the RPC is extracted from the injected object', () => {
    installAndroidBridge(() =>
      JSON.stringify({ ok: true, status: 200, body: {} }),
    )
    const android = (window as Window & { SepzokAndroid: { studioAgentRpc: Function } })
      .SepzokAndroid
    const extracted = android.studioAgentRpc
    assert.throws(
      () => extracted('host-token', 'start', '{}'),
      /non-injected object/,
    )
  })

  it('start abort and subscribe use a member call', async () => {
    const methods: string[] = []
    let startBody: Record<string, unknown> | null = null
    installAndroidBridge((_token, method, bodyJson) => {
      methods.push(String(method))
      const body = JSON.parse(String(bodyJson || '{}')) as Record<string, unknown>
      if (method === 'start') {
        startBody = body
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { runId: 'run-1', phase: 'running' },
        })
      }
      if (method === 'subscribe') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: {
            runId: 'run-1',
            phase: 'done',
            seq: 1,
            events: [{ type: 'done', text: 'ok' }],
            files: { 'index.html': '<p>ok</p>' },
            endReason: 'finished',
            assistantSummary: 'ok',
          },
        })
      }
      if (method === 'abort') {
        return JSON.stringify({ ok: true, status: 200, body: { runId: 'run-1' } })
      }
      return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
    })
    assert.equal(isStudioAgentNativeAvailable(), true)
    setLocaleForTests('en')
    const result = await runStudioAgentNative({
      settings: {} as never,
      sessionId: 'sess-native-1',
      userPrompt: 'hi',
      history: [
        {
          id: 'old',
          role: 'user',
          content: '初始目标：做记账',
          createdAt: 1,
          kind: 'chat',
        },
        {
          id: 'a0',
          role: 'assistant',
          content: '先记账',
          createdAt: 2,
          kind: 'chat',
        },
        {
          id: 'u1',
          role: 'user',
          content: '改成待办',
          createdAt: 3,
          kind: 'chat',
        },
        {
          id: 'a1',
          role: 'assistant',
          content: '好',
          createdAt: 4,
          kind: 'chat',
        },
      ],
      files: { 'index.html': '<p></p>' },
      meta: { name: 't', description: '', entry: 'index.html' },
      pack: { ...pack, loop: { ...pack.loop, historyRecent: 2 } },
    })
    assert.equal(result.endReason, 'finished')
    assert.ok(startBody)
    const packBody = (startBody as { pack: { id: string; systemPrompt: string } }).pack
    assert.equal(packBody.id, 'community.mini')
    assert.equal(packBody.systemPrompt, '只做轻应用。')
    const schemas = (
      startBody as {
        pack: {
          toolSchemas: Array<{ function?: { name?: string; parameters?: { properties?: Record<string, unknown> } } }>
        }
      }
    ).pack.toolSchemas
    const writeFile = schemas.find((row) => row.function?.name === 'write_file')
    assert.ok(writeFile?.function?.parameters?.properties?.contents)
    assert.deepEqual(
      (writeFile?.function as { parameters?: { required?: string[] } } | undefined)
        ?.parameters?.required,
      ['path', 'contents'],
    )
    assert.equal(writeFile?.function?.parameters?.properties?.content, undefined)
    assert.equal(writeFile?.function?.parameters?.properties?.text, undefined)
    assert.equal(writeFile?.function?.parameters?.properties?.body, undefined)
    const checkPreview = schemas.find((row) => row.function?.name === 'check_preview')
    const checkDesc =
      (checkPreview?.function as { description?: string } | undefined)?.description || ''
    assert.equal(checkDesc, 'Preview check. Required after changes.')
    assert.notEqual(checkDesc, 'check_preview')
    assert.doesNotMatch(checkDesc, /预览检查/)
    assert.equal((startBody as { sessionId?: string }).sessionId, 'sess-native-1')
    assert.equal((startBody as { locale?: string }).locale, 'en')
    const startPrompt = (startBody as { userPrompt: string }).userPrompt
    assert.equal(readLlmUserTurn(), startPrompt)
    assert.match(startPrompt, /\[User-visible language\]/)
    assert.match(startPrompt, /UI locale is en/)
    assert.doesNotMatch(startPrompt, /界面是/)
    assert.match(startPrompt, /hi/)
    const cloud = (
      startBody as {
        cloud: { refreshToken: unknown; scaleToZero: unknown; accessToken: unknown }
      }
    ).cloud
    assert.equal(typeof cloud.refreshToken, 'string')
    assert.equal(typeof cloud.scaleToZero, 'boolean')
    assert.equal(typeof cloud.accessToken, 'string')
    assert.deepEqual((startBody as { absorb?: unknown }).absorb, {
      parallel: false,
      jobs: false,
      explore: false,
    })
    assert.equal(
      ((startBody as { pack: { tools: string[] } }).pack.tools || []).includes(
        'explore_readonly',
      ),
      false,
    )
    assert.equal((startBody as { ideaDiscussActive?: boolean }).ideaDiscussActive, false)
    assert.equal((startBody as { heapSampleVerbose?: boolean }).heapSampleVerbose, false)
    assert.equal((startBody as { liveOutput?: boolean }).liveOutput, true)
    assert.equal((startBody as { files?: unknown }).files, undefined)
    const fileIndex = (startBody as { fileIndex: Array<{ path: string }> }).fileIndex
    assert.ok(fileIndex.some((row) => row.path === 'index.html'))
    const hist = (startBody as { history: Array<{ role: string; content: string }> }).history
    assert.ok(hist.every((row) => typeof row.content === 'string'))
    assert.ok(!hist.some((row) => row.content === '初始目标：做记账'))
    assert.ok(
      hist.some(
        (row) =>
          String(row.content).includes('更早的用户要求') ||
          String(row.content).includes('对话摘要'),
      ),
    )
    assert.ok(hist.some((row) => row.content === '改成待办'))
    assert.ok(methods.includes('start'))
    assert.ok(methods.includes('subscribe'))
    abortStudioAgentNative('run-1')
    assert.ok(methods.includes('abort'))
    const snap = subscribeStudioAgentNative('run-1', 0)
    assert.equal(snap.phase, 'done')
  })

  it('start forwards annotated screenshot attachments', async () => {
    const shot = 'data:image/jpeg;base64,ANNOTATED_MARKS'
    let startBody: Record<string, unknown> | null = null
    installAndroidBridge((_token, method, bodyJson) => {
      const body = JSON.parse(String(bodyJson || '{}')) as Record<string, unknown>
      if (method === 'start') {
        startBody = body
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { runId: 'run-shot', phase: 'running' },
        })
      }
      if (method === 'subscribe') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: {
            runId: 'run-shot',
            phase: 'done',
            seq: 1,
            events: [{ type: 'done', text: 'ok' }],
            files: { 'index.html': '<p>ok</p>' },
            endReason: 'finished',
            assistantSummary: 'ok',
          },
        })
      }
      return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
    })
    await runStudioAgentNative({
      settings: {} as never,
      userPrompt: '请按这张标注过的截图修改应用。',
      history: [],
      files: { 'index.html': '<p></p>' },
      meta: { name: 't', description: '', entry: 'index.html' },
      pack,
      attachments: [
        { id: 'img', mime: 'image/jpeg', dataUrl: shot, name: 'annotate.jpg' },
      ],
    })
    const attachments = (
      startBody as { attachments: Array<{ dataUrl: string; name?: string }> }
    ).attachments
    assert.equal(attachments?.length, 1)
    assert.equal(attachments[0]?.dataUrl, shot)
    assert.equal(attachments[0]?.name, 'annotate.jpg')
  })

  it('strips the light-app guide tail and adds a standalone work hint for MiniCPM', async () => {
    let startBody: Record<string, unknown> | null = null
    installAndroidBridge((_token, method, bodyJson) => {
      const body = JSON.parse(String(bodyJson || '{}')) as Record<string, unknown>
      if (method === 'start') {
        startBody = body
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { runId: 'run-m', phase: 'running' },
        })
      }
      if (method === 'subscribe') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: {
            runId: 'run-m',
            phase: 'done',
            seq: 1,
            events: [{ type: 'done', text: 'ok' }],
            files: {},
            endReason: 'finished',
            assistantSummary: 'ok',
          },
        })
      }
      return JSON.stringify({ ok: true, status: 200, body: {} })
    })
    setLocaleForTests('zh-CN')
    await runStudioAgentNative({
      settings: {} as never,
      userPrompt: `无感倒数。${LIGHT_APP_CONSTRAINT}`,
      history: [],
      files: { 'index.html': '<main></main>' },
      meta: { name: 't', description: '', entry: 'index.html' },
      pack: {
        ...pack,
        id: 'official.standalone',
        domain: 'app',
        workspace: 'light-app',
      },
    })
    const prompt = (startBody as { userPrompt: string }).userPrompt
    assert.match(prompt, /无感倒数/)
    assert.doesNotMatch(prompt, /先骨架/)
    assert.match(prompt, /独立网页/)
    assert.match(prompt, /styles\.css/)
  })

  it('attaches the unconfirmed-plan work hint for official.app', async () => {
    let startBody: Record<string, unknown> | null = null
    installAndroidBridge((_token, method, bodyJson) => {
      const body = JSON.parse(String(bodyJson || '{}')) as Record<string, unknown>
      if (method === 'start') {
        startBody = body
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { runId: 'run-plan', phase: 'running' },
        })
      }
      if (method === 'subscribe') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: {
            runId: 'run-plan',
            phase: 'done',
            seq: 1,
            events: [{ type: 'done', text: 'ok' }],
            files: {},
            endReason: 'finished',
            assistantSummary: 'ok',
          },
        })
      }
      return JSON.stringify({ ok: true, status: 200, body: {} })
    })
    setLocaleForTests('zh-CN')
    await runStudioAgentNative({
      settings: {} as never,
      userPrompt:
        '计划：第1条 id:i1 「输入分钟数并开始倒数」\n提供几个默认配置',
      history: [],
      files: {
        'index.html':
          '<main id="app" data-pocket-empty-starter="1"><h1>倒数计时贴</h1><p>hint</p></main>',
      },
      meta: {
        name: '倒数计时贴',
        description: '',
        entry: 'index.html',
        createPlan: {
          goal: '倒数',
          name: '倒数计时贴',
          items: [
            { id: 'i1', label: '输入分钟数并开始倒数', status: 'todo' },
            { id: 'i2', label: '大号数字显示剩余时间', status: 'todo' },
          ],
          revision: 1,
          updatedAt: 1,
        },
      },
      pack: {
        ...pack,
        id: OFFICIAL_HARNESS_IDS.app,
        domain: 'app',
        workspace: 'light-app',
      },
    })
    const prompt = (startBody as { userPrompt: string }).userPrompt
    assert.match(prompt, /提供几个默认配置/)
    assert.match(prompt, /还没确定/)
    assert.match(prompt, /update_create_plan/)
    assert.doesNotMatch(prompt, /一轮做完/)
  })

  it('overlays MiniCPM shortCtx prefs onto the native start pack', async () => {
    const memory = new Map<string, string>()
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        get length() {
          return memory.size
        },
        clear() {
          memory.clear()
        },
        getItem(key: string) {
          return memory.has(key) ? memory.get(key)! : null
        },
        key(index: number) {
          return [...memory.keys()][index] ?? null
        },
        removeItem(key: string) {
          memory.delete(key)
        },
        setItem(key: string, value: string) {
          memory.set(key, String(value))
        },
      },
      configurable: true,
    })
    setMinicpmShortCtxFlag('discloseToolsByTurn', false)
    let startBody: Record<string, unknown> | null = null
    installAndroidBridge((_token, method, bodyJson) => {
      const body = JSON.parse(String(bodyJson || '{}')) as Record<string, unknown>
      if (method === 'start') {
        startBody = body
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { runId: 'run-ctx', phase: 'running' },
        })
      }
      if (method === 'subscribe') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: {
            runId: 'run-ctx',
            phase: 'done',
            seq: 1,
            events: [{ type: 'done', text: 'ok' }],
            files: {},
            endReason: 'finished',
            assistantSummary: 'ok',
          },
        })
      }
      return JSON.stringify({ ok: true, status: 200, body: {} })
    })
    await runStudioAgentNative({
      settings: {} as never,
      userPrompt: 'hi',
      history: [],
      files: { 'index.html': '<main></main>' },
      meta: { name: 't', description: '', entry: 'index.html' },
      pack: {
        format: 'sepzap-studio-harness',
        version: 1,
        id: OFFICIAL_HARNESS_IDS.suite,
        title: '短页',
        domain: 'app',
        workspace: 'light-app',
        systemPrompt: '只做轻应用。',
        tools: [],
        loop: {
          requirePreview: true,
          shortCtx: {
            fitBudgetToNctx: true,
            discloseToolsByTurn: true,
          },
        },
      },
    })
    const shortCtx = (
      startBody as {
        pack: { loop: { shortCtx?: { discloseToolsByTurn?: boolean; fitBudgetToNctx?: boolean } } }
      }
    ).pack.loop.shortCtx
    assert.equal(shortCtx?.discloseToolsByTurn, false)
    assert.equal(shortCtx?.fitBudgetToNctx, true)
  })

  it('follow provides a missing file and journals heap compact', async () => {
    const methods: string[] = []
    const provided: Array<Record<string, unknown>> = []
    installAndroidBridge((_token, method, bodyJson) => {
      methods.push(String(method))
      const body = JSON.parse(String(bodyJson || '{}')) as Record<string, unknown>
      if (method === 'provideFile') {
        provided.push(body)
        return JSON.stringify({ ok: true, status: 200, body })
      }
      if (method === 'subscribe') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: {
            runId: 'run-file',
            phase: 'done',
            seq: 3,
            events: [
              { type: 'need_file', path: 'index.html', seq: 1 },
              {
                type: 'studio_heap_compact',
                used: 80,
                max: 100,
                released: ['js_files'],
                appId: 'app-1',
                reason: 'loop_heap',
                seq: 2,
              },
              { type: 'done', text: 'ok', seq: 3 },
            ],
            endReason: 'finished',
            assistantSummary: 'ok',
          },
        })
      }
      return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
    })
    const result = await followStudioAgentNative({
      runId: 'run-file',
      appId: 'app-1',
    })
    assert.equal(result.endReason, 'finished')
    assert.ok(methods.includes('provideFile'))
    assert.equal(provided[0]?.path, 'index.html')
    assert.ok(!('files' in (provided[0] || {})))
  })

  it('publishes one committed completion per run even when live done overtakes history', async () => {
    const shown: string[] = []
    for (const runId of ['first', 'second']) {
      const history = [
        { type: 'turn', turn: 1, seq: 1 },
        { type: 'tool_end', toolName: 'write_file', dirtyPaths: ['index.html'], seq: 2 },
        { type: 'done', text: 'Early result', seq: 3 },
      ]
      const final = { type: 'done', text: 'Updated', seq: 4, nextSteps: ['Open it'] }
      let reads = 0
      installAndroidBridge((_token, method) => {
        assert.equal(method, 'subscribe')
        reads++
        return JSON.stringify({ ok: true, status: 200, body: reads === 1
          ? { runId, phase: 'running', seq: 3, events: history }
          : { runId, phase: 'done', seq: 4, endReason: 'finished', assistantSummary: 'Updated',
              events: [...history, final] } })
      })
      const result = await followStudioAgentNative({
        runId,
        onEvent: event => {
          if (event.type === 'turn') {
            window.dispatchEvent(new CustomEvent(STUDIO_AGENT_NATIVE_EVENT, {
              detail: { runId, seq: 4, event: final },
            }))
          }
          shown.push(event.type + ':' + event.seq)
          if (event.type === 'done') {
            assert.equal(event.text, 'Updated')
            assert.deepEqual(event.nextSteps, ['Open it'])
          }
        },
      })
      assert.equal(result.assistantSummary, 'Updated')
      assert.equal(result.workspace.mutatedThisRun, true)
      assert.deepEqual(result.workspace.finishNextSteps, ['Open it'])
    }
    assert.deepEqual(shown, ['turn:1', 'tool_end:2', 'done:4', 'turn:1', 'tool_end:2', 'done:4'])
  })

  it('ignores an early live completion and recovers a skipped file update before final done', async () => {
    let complete = false
    const seen: string[] = []
    const runId = 'early'
    const notify = (seq: number) => window.dispatchEvent(new CustomEvent(STUDIO_AGENT_NATIVE_EVENT, {
      detail: { runId, seq, event: { type: 'done', text: 'Updated' } },
    }))
    installAndroidBridge(() => JSON.stringify({ ok: true, status: 200, body: complete
      ? { phase: 'done', endReason: 'finished', assistantSummary: 'Updated', seq: 4, events: [
          { type: 'done', seq: 2, text: 'Updated' },
          { type: 'tool_end', seq: 3, toolName: 'write_file', dirtyPaths: ['index.html'] },
          { type: 'done', seq: 4, text: 'Updated', nextSteps: ['Continue'] },
        ] }
      : { phase: 'running', seq: 1, events: [] } }))
    const pending = followStudioAgentNative({
      runId, onEvent: event => seen.push(event.type + ':' + event.seq),
    })
    notify(2)
    await new Promise(resolve => setImmediate(resolve))
    assert.deepEqual(seen, [])
    complete = true
    notify(4)
    const result = await pending
    assert.deepEqual(seen, ['tool_end:3', 'done:4'])
    assert.equal(result.workspace.mutatedThisRun, true)
    assert.deepEqual(result.workspace.finishNextSteps, ['Continue'])
  })

  it('folds distinct completion sequences from a single background snapshot', async () => {
    const seen: number[] = []
    installAndroidBridge(() => JSON.stringify({ ok: true, status: 200, body: {
      phase: 'done', endReason: 'finished', assistantSummary: 'Updated', seq: 7,
      events: [
        { type: 'done', seq: 6, text: 'Updated', nextSteps: ['Next'] },
        { type: 'done', seq: 7, text: 'Updated' },
      ],
    } }))
    await followStudioAgentNative({
      runId: 'background',
      onEvent: event => {
        seen.push(event.seq!)
        assert.deepEqual(event.nextSteps, ['Next'])
      },
    })
    assert.deepEqual(seen, [7])
  })

  it('aborting during replay cancels queued live events and never starts polling', async t => {
    const interval = t.mock.method(globalThis, 'setInterval')
    const ac = new AbortController()
    const seen: string[] = []
    installAndroidBridge(() => JSON.stringify({ ok: true, status: 200, body: {
      phase: 'running', seq: 2, events: [
        { type: 'turn', seq: 1, turn: 1 },
        { type: 'text', seq: 2, text: 'late' },
      ],
    } }))
    await assert.rejects(followStudioAgentNative({
      runId: 'cancel', signal: ac.signal,
      onEvent: event => {
        seen.push(event.type)
        window.dispatchEvent(new CustomEvent(STUDIO_AGENT_NATIVE_EVENT, {
          detail: { runId: 'cancel', seq: 3, event: { type: 'done', text: 'late' } },
        }))
        ac.abort()
      },
    }), { name: 'AbortError' })
    await new Promise(resolve => setImmediate(resolve))
    assert.deepEqual(seen, ['turn'])
    assert.equal(interval.mock.callCount(), 0)
  })

  it('follow catches up after the event listener is attached', async () => {
    let subscribeCalls = 0
    installAndroidBridge((_token, method) => {
      if (method === 'subscribe') {
        subscribeCalls += 1
        if (subscribeCalls === 1) {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: {
              runId: 'run-2',
              phase: 'done',
              seq: 2,
              events: [{ type: 'done', text: 'ok' }],
              files: { 'index.html': '<p>ok</p>' },
              endReason: 'finished',
              assistantSummary: 'ok',
            },
          })
        }
        return JSON.stringify({
          ok: true,
          status: 200,
          body: {
            runId: 'run-2',
            phase: 'done',
            seq: 2,
            events: [],
            files: { 'index.html': '<p>ok</p>' },
            endReason: 'finished',
            assistantSummary: 'ok',
          },
        })
      }
      return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
    })
    const result = await followStudioAgentNative({ runId: 'run-2' })
    assert.equal(result.endReason, 'finished')
    assert.ok(subscribeCalls >= 1)
  })

  it('resultFromSnap uses snapshot ask instead of hardcoded liveAsk null', async () => {
    installAndroidBridge((_token, method) => {
      if (method === 'subscribe') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: {
            runId: 'run-ask',
            phase: 'awaiting_user',
            seq: 4,
            events: [
              {
                type: 'needs_input',
                seq: 4,
                question: '版面可以吗？',
                options: ['可以', '再改'],
                purpose: 'feedback',
              },
            ],
            files: { 'index.html': '<p>ok</p>' },
            endReason: 'awaiting_user',
            assistantSummary: '版面可以吗？',
            liveAsk: null,
            pendingAsk: {
              question: '版面可以吗？',
              options: ['可以', '再改'],
              purpose: 'feedback',
            },
          },
        })
      }
      return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
    })
    const result = await followStudioAgentNative({ runId: 'run-ask' })
    assert.equal(result.endReason, 'awaiting_user')
    assert.equal(result.workspace.awaitingUser?.question, '版面可以吗？')
    assert.deepEqual(result.workspace.awaitingUser?.options, ['可以', '再改'])
    assert.equal(result.workspace.awaitingUser?.purpose, 'feedback')
    assert.equal(result.workspace.liveAsk, null)
  })

  it('resultFromSnap keeps catalog icon from native snapshot', async () => {
    installAndroidBridge((_token, method) => {
      if (method === 'subscribe') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: {
            runId: 'run-icon',
            phase: 'done',
            seq: 2,
            events: [],
            endReason: 'finished',
            assistantSummary: 'ok',
            icon: {
              kind: 'catalog',
              id: 'plus',
              color: '#ffffff',
              background: '#3b6ef6',
            },
          },
        })
      }
      return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
    })
    const result = await followStudioAgentNative({ runId: 'run-icon' })
    assert.deepEqual(result.workspace.meta.icon, {
      kind: 'catalog',
      id: 'plus',
      color: '#ffffff',
      background: '#3b6ef6',
    })
  })

  it('resultFromSnap recovers createPlan from update_create_plan tool_end', async () => {
    installAndroidBridge((_token, method) => {
      if (method === 'subscribe') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: {
            runId: 'run-plan',
            phase: 'done',
            seq: 3,
            events: [
              {
                type: 'tool_end',
                seq: 3,
                toolName: 'update_create_plan',
                isError: false,
                createPlan: {
                  goal: '记花销',
                  items: [
                    { id: 'a', label: '加一笔', status: 'todo' },
                    { id: 'b', label: '看合计', status: 'todo' },
                  ],
                  name: '每日花销',
                  revision: 1,
                  updatedAt: 42,
                },
              },
            ],
            endReason: 'finished',
            assistantSummary: 'ok',
          },
        })
      }
      return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
    })
    const result = await followStudioAgentNative({ runId: 'run-plan' })
    assert.equal(result.workspace.meta.createPlan?.name, '每日花销')
    assert.equal(result.workspace.meta.createPlan?.revision, 1)
    assert.match(result.workspace.meta.createPlan?.goal || '', /记花销/)
    assert.equal(result.workspace.mutatedThisRun, false)
  })

  it('resultFromSnap keeps set_meta quickActions from native snapshot', async () => {
    installAndroidBridge((_token, method) => {
      if (method === 'subscribe') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: {
            runId: 'run-actions',
            phase: 'done',
            seq: 3,
            events: [
              {
                type: 'tool_end',
                seq: 3,
                toolName: 'set_meta',
                isError: false,
                quickActions: [{ id: 'compose', label: '按描述编曲' }],
              },
            ],
            endReason: 'finished',
            assistantSummary: 'ok',
          },
        })
      }
      return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
    })
    const result = await followStudioAgentNative({ runId: 'run-actions' })
    assert.deepEqual(result.workspace.meta.quickActions, [
      { id: 'compose', label: '按描述编曲' },
    ])
  })

  it('resultFromSnap ignores plan-doc dirtyPaths when recovering mutatedThisRun', async () => {
    installAndroidBridge((_token, method) => {
      if (method === 'subscribe') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: {
            runId: 'run-plan-dirty',
            phase: 'done',
            seq: 4,
            events: [
              {
                type: 'tool_end',
                seq: 4,
                toolName: 'write_file',
                isError: false,
                dirtyPaths: ['plans/1.md'],
              },
            ],
            endReason: 'finished',
            assistantSummary: 'ok',
          },
        })
      }
      return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
    })
    const planOnly = await followStudioAgentNative({ runId: 'run-plan-dirty' })
    assert.equal(planOnly.workspace.mutatedThisRun, false)
    installAndroidBridge((_token, method) => {
      if (method === 'subscribe') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: {
            runId: 'run-app-dirty',
            phase: 'done',
            seq: 5,
            events: [
              {
                type: 'tool_end',
                seq: 5,
                toolName: 'write_file',
                isError: false,
                dirtyPaths: ['plans/1.md', 'index.html'],
              },
            ],
            endReason: 'incomplete',
            assistantSummary: '还差一点',
          },
        })
      }
      return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
    })
    const appFiles = await followStudioAgentNative({ runId: 'run-app-dirty' })
    assert.equal(appFiles.workspace.mutatedThisRun, true)
  })

  it('parseNativeCreatePlan and latestCreatePlanFromEvents read plan docs on write_file', () => {
    const plan = parseNativeCreatePlan({
      goal: '记花销',
      items: [
        { id: 'a', label: '加一笔', status: 'todo' },
        { id: 'b', label: '看合计', status: 'todo' },
      ],
      revision: 2,
      updatedAt: 99,
      name: '每日花销',
    })
    assert.equal(plan?.name, '每日花销')
    assert.deepEqual(
      latestCreatePlanFromEvents([
        {
          type: 'tool_end',
          toolName: 'write_file',
          createPlan: plan,
        },
      ]),
      plan,
    )
    assert.equal(
      latestCreatePlanFromEvents([
        {
          type: 'tool_end',
          toolName: 'write_file',
        },
      ]),
      undefined,
    )
    assert.equal(
      latestCreatePlanFromEvents([
        {
          type: 'tool_end',
          toolName: 'update_create_plan',
          isError: true,
          createPlan: plan,
        },
      ]),
      undefined,
    )
    assert.deepEqual(
      latestCreatePlanFromEvents([
        {
          type: 'tool_end',
          toolName: 'update_create_plan',
          createPlan: plan,
        },
        {
          type: 'tool_end',
          toolName: 'update_create_plan',
          createPlan: null,
        },
      ]),
      plan,
      'later null must not wipe an earlier usable plan',
    )
  })

  it('parseNativeAppIcon rejects display names and accepts null clear', () => {
    assert.equal(parseNativeAppIcon(null), null)
    assert.equal(parseNativeAppIcon(undefined), undefined)
    assert.equal(parseNativeAppIcon({ kind: 'catalog', id: '' }), undefined)
    assert.equal(parseNativeAppIcon({ id: 'clock' }), undefined)
    assert.deepEqual(parseNativeAppIcon({ kind: 'catalog', id: 'clock' }), {
      kind: 'catalog',
      id: 'clock',
    })
  })

  it('follow settles from status phase when done event never arrives', async () => {
    const { mock } = await import('node:test')
    mock.timers.enable({ apis: ['setInterval'] })
    try {
      let subscribeCalls = 0
      installAndroidBridge((_token, method) => {
        if (method === 'status') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: {
              runId: 'run-poll',
              phase: 'done',
              seq: 2,
              endReason: 'finished',
              assistantSummary: 'ok',
            },
          })
        }
        if (method === 'subscribe') {
          subscribeCalls += 1
          if (subscribeCalls === 1) {
            return JSON.stringify({
              ok: true,
              status: 200,
              body: {
                runId: 'run-poll',
                phase: 'running',
                seq: 1,
                events: [],
              },
            })
          }
          return JSON.stringify({
            ok: true,
            status: 200,
            body: {
              runId: 'run-poll',
              phase: 'done',
              seq: 2,
              events: [],
              endReason: 'finished',
              assistantSummary: 'ok',
            },
          })
        }
        return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
      })
      const pending = followStudioAgentNative({ runId: 'run-poll' })
      await Promise.resolve()
      await Promise.resolve()
      mock.timers.tick(STUDIO_NATIVE_FOLLOW_STATUS_MS)
      const result = await pending
      assert.equal(result.endReason, 'finished')
      assert.ok(subscribeCalls >= 2)
    } finally {
      mock.timers.reset()
    }
  })

  it('follow does not settle while status stays running', async () => {
    const { mock } = await import('node:test')
    mock.timers.enable({ apis: ['setInterval'] })
    let settled = false
    try {
      installAndroidBridge((_token, method) => {
        if (method === 'status' || method === 'subscribe' || method === 'abort') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: {
              runId: 'run-wait',
              phase: 'running',
              seq: 1,
              events: [],
            },
          })
        }
        return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
      })
      const ac = new AbortController()
      const pending = followStudioAgentNative({
        runId: 'run-wait',
        signal: ac.signal,
      }).then((row) => {
        settled = true
        return row
      })
      await Promise.resolve()
      await Promise.resolve()
      mock.timers.tick(STUDIO_NATIVE_FOLLOW_STATUS_MS)
      mock.timers.tick(STUDIO_NATIVE_FOLLOW_STATUS_MS)
      await Promise.resolve()
      assert.equal(settled, false)
      ac.abort()
      await pending.catch(() => {})
    } finally {
      mock.timers.reset()
    }
  })

  it('follow rejects a stop even when the abort bridge throws', async () => {
    installAndroidBridge((_token, method) => {
      if (method === 'abort') throw new Error('bridge down')
      if (method === 'status' || method === 'subscribe') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: {
            runId: 'run-abort-throw',
            phase: 'running',
            seq: 1,
            events: [],
          },
        })
      }
      return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
    })
    const ac = new AbortController()
    const pending = followStudioAgentNative({
      runId: 'run-abort-throw',
      signal: ac.signal,
    })
    ac.abort()
    await assert.rejects(
      pending,
      (err: unknown) => err instanceof DOMException && err.name === 'AbortError',
    )
  })

  it('does not start a native run when stop already aborted', async () => {
    const methods: string[] = []
    installAndroidBridge((_token, method) => {
      methods.push(String(method))
      return JSON.stringify({ ok: true, status: 200, body: { runId: 'run-late' } })
    })
    const ac = new AbortController()
    ac.abort()
    await assert.rejects(
      runStudioAgentNative({
        settings: {} as never,
        userPrompt: 'hi',
        history: [],
        files: {},
        meta: { name: 't', description: '', entry: 'index.html' },
        signal: ac.signal,
        pack,
      }),
      (err: unknown) => err instanceof DOMException && err.name === 'AbortError',
    )
    assert.equal(methods.includes('start'), false)
  })

  it('reads the latest live_ask from the event buffer', () => {
    const fromEvents = latestAskFromEvents([
      { type: 'text', text: '先想一下' },
      {
        type: 'live_ask',
        question: '先做哪块？',
        options: ['列表', '设置'],
        purpose: 'plan',
      },
    ])
    assert.equal(fromEvents.liveAsk?.question, '先做哪块？')
    assert.equal(fromEvents.pendingAsk, null)
    const resolved = resolveNativeSnapshotAsk({
      liveAsk: null,
      pendingAsk: null,
      events: [
        {
          type: 'needs_input',
          question: '版面可以吗？',
          options: ['可以'],
          purpose: 'feedback',
        },
      ],
    })
    assert.equal(resolved.pendingAsk?.question, '版面可以吗？')
    assert.equal(resolved.liveAsk, null)
    const afterResume = resolveNativeSnapshotAsk({
      liveAsk: null,
      pendingAsk: null,
      phase: 'running',
      events: [
        {
          type: 'needs_input',
          question: '版面可以吗？',
          options: ['可以'],
          purpose: 'feedback',
        },
      ],
    })
    assert.equal(afterResume.pendingAsk, null)
  })

  it('previewCapture uses a member call and returns a JPEG data URL', () => {
    installAndroidBridge(function studioAgentRpc(this: unknown, _token, method) {
      assert.equal(method, 'previewCapture')
      return JSON.stringify({
        ok: true,
        status: 200,
        body: { dataUrl: 'data:image/jpeg;base64,abc' },
      })
    })
    assert.equal(
      studioAgentPreviewCapture(),
      'data:image/jpeg;base64,abc',
    )
    const android = (
      window as Window & { SepzokAndroid: { studioAgentRpc: Function } }
    ).SepzokAndroid
    const extracted = android.studioAgentRpc
    assert.throws(
      () => extracted('host-token', 'previewCapture', '{}'),
      /non-injected object/,
    )
  })

  it('parses requestedCapabilities from native snapshots (declared, cleared, omitted)', () => {
    assert.equal(parseNativeRequestedCapabilities(undefined), undefined)
    assert.equal(parseNativeRequestedCapabilities(null), null)
    assert.equal(parseNativeRequestedCapabilities([]), null)
    assert.deepEqual(
      parseNativeRequestedCapabilities([
        {
          connectionId: 'sepzok-speech',
          capabilities: ['speech_synthesis'],
          description: '最后十秒报数',
          optional: true,
        },
      ]),
      [
        {
          connectionId: 'sepzok-speech',
          capabilities: ['speech_synthesis'],
          description: '最后十秒报数',
          optional: true,
        },
      ],
    )
  })

  it('forwards requestedCapabilities and appSpec from native subscribe into result.workspace.meta', async () => {
    installAndroidBridge(function studioAgentRpc(this: unknown, _token, method) {
      assert.equal(method, 'subscribe')
      return JSON.stringify({
        ok: true,
        status: 200,
        body: {
          runId: 'run-caps',
          phase: 'done',
          endReason: 'finished',
          seq: 2,
          entry: 'index.html',
          name: '组间休息',
          description: '倒计时和报数',
          assistantSummary: '已完成',
          requestedCapabilities: [
            {
              connectionId: 'sepzok-speech',
              capabilities: ['speech_synthesis'],
              description: '最后十秒报数',
              optional: true,
            },
          ],
          appSpec: {
            purpose: '组间休息倒计时',
            features: ['最后十秒报数'],
          },
          events: [],
        },
      })
    })
    const res = await followStudioAgentNative({ runId: 'run-caps' })
    assert.deepEqual(res.workspace.meta.requestedCapabilities, [
      {
        connectionId: 'sepzok-speech',
        capabilities: ['speech_synthesis'],
        description: '最后十秒报数',
        optional: true,
      },
    ])
    assert.equal(res.workspace.meta.appSpec?.purpose, '组间休息倒计时')
  })

  it('Android native core updates requestedCapabilities outside file patches and includes it in snapshot', () => {
    const opsPath = resolve(
      process.cwd(),
      'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioAgentCoreOps.kt',
    )
    const corePath = resolve(
      process.cwd(),
      'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioAgentCore.kt',
    )
    const opsSrc = readFileSync(opsPath, 'utf8')
    const coreSrc = readFileSync(corePath, 'utf8')

    const capsUpdateIdx = opsSrc.indexOf('state.requestedCapabilitiesJson = ev.requestedCapabilities')
    const filesBranchIdx = opsSrc.indexOf('if (ev.files != null || ev.deletedPaths != null || ev.dirtyPaths != null)')
    assert.ok(capsUpdateIdx > 0, 'StudioAgentCoreOps.kt must update state.requestedCapabilitiesJson')
    assert.ok(filesBranchIdx > 0, 'StudioAgentCoreOps.kt must contain file patch branch')
    assert.ok(
      capsUpdateIdx < filesBranchIdx,
      'requestedCapabilities must update outside/before the file-mutation branch so set_meta alone persists it',
    )

    const snapStart = coreSrc.indexOf('private fun snapshot(')
    const snapEnd = coreSrc.indexOf('private fun runLoop(')
    assert.ok(snapStart > 0 && snapEnd > snapStart)
    const snapBody = coreSrc.slice(snapStart, snapEnd)
    assert.match(snapBody, /body\.put\("requestedCapabilities"/)
    assert.match(snapBody, /body\.put\("appSpec"/)

    const resumeStart = coreSrc.indexOf('private fun resumeAsk(')
    const resumeEnd = coreSrc.indexOf('private fun status(')
    assert.ok(resumeStart > 0 && resumeEnd > resumeStart)
    const resumeBody = coreSrc.slice(resumeStart, resumeEnd)
    assert.match(resumeBody, /StudioAgentAskMeta\.afterUserAnswered\(\)/)
    assert.match(resumeBody, /state\.pendingAsk\s*=\s*cleared\.pendingAsk/)
  })
})
