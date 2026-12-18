import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, describe, it } from 'node:test'
import { buildSessionStatPayload } from '../cloud/sessionStats.ts'
import {
  attachFeedbackLlmTrace,
  buildFeedbackSessionSnapshot,
} from '../diagnostics/feedbackSession.ts'
import {
  USER_FEEDBACK_PACK_MAX_BYTES,
  buildUserFeedbackPack,
} from '../diagnostics/userFeedback.ts'
import {
  LLM_TRACE_GROOM_DEBOUNCE_MS,
  LLM_TRACE_STORAGE_KEY,
  appendAgentEvent,
  collapseLlmTrace,
  decodeLlmTraceSidecar,
  foldLlmRequestPayload,
  groomLlmTraces,
  hashTracePrefix,
  installLlmTraceStoreForTests,
  isLlmTraceEnabled,
  projectCalls,
  readLlmTrace,
  readLlmTraceForInspector,
  resetGroomLlmTracesScheduleForTests,
  setLlmTraceEnabled,
  type LlmTraceSidecar,
  type LlmTraceStore,
} from './agentEventLog.ts'
import type { SessionInspectorRow } from './sessionInspector.ts'

const memory = new Map<string, string>()

function installLocalStorageMock() {
  const store: Storage = {
    get length() {
      return memory.size
    },
    clear() {
      memory.clear()
    },
    getItem(key) {
      return memory.get(key) ?? null
    },
    key(index) {
      return [...memory.keys()][index] ?? null
    },
    removeItem(key) {
      memory.delete(key)
    },
    setItem(key, value) {
      memory.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: store,
  })
}

function memoryTraceStore(): LlmTraceStore & { rows: Map<string, LlmTraceSidecar> } {
  const rows = new Map<string, LlmTraceSidecar>()
  return {
    rows,
    async get(id) {
      return rows.get(id) ?? null
    },
    async put(sidecar) {
      rows.set(sidecar.sessionId, structuredClone(sidecar))
    },
    async delete(id) {
      rows.delete(id)
    },
    async list() {
      return [...rows.values()].map((row) => structuredClone(row))
    },
  }
}

function inspectorRow(): SessionInspectorRow {
  return {
    id: 'sess-1',
    title: '海报',
    appId: 'app-1',
    appName: '海报',
    appDeleted: false,
    source: 'studio',
    status: 'completed',
    messageCount: 1,
    errorCount: 0,
    updatedAt: 2,
    createdAt: 1,
    excerpt: '做一张海报',
    messages: [{ role: 'user', kind: 'chat', content: '做一张海报' }],
  }
}

describe('agentEventLog', () => {
  const store = memoryTraceStore()

  afterEach(() => {
    memory.clear()
    store.rows.clear()
    installLlmTraceStoreForTests(null)
    resetGroomLlmTracesScheduleForTests()
  })

  it('defaults on and explicit 0 disables then grooms all', async () => {
    installLocalStorageMock()
    installLlmTraceStoreForTests(store)
    assert.equal(isLlmTraceEnabled(), true)
    await appendAgentEvent('a', 'run_start', {})
    assert.ok(await readLlmTrace('a'))
    setLlmTraceEnabled(false)
    assert.equal(localStorage.getItem(LLM_TRACE_STORAGE_KEY), '0')
    assert.equal(isLlmTraceEnabled(), false)
    const { collapseAllLlmTracesToSession } = await import('./agentEventLog.ts')
    await collapseAllLlmTracesToSession()
    assert.equal(await readLlmTrace('a'), null)
  })

  it('stores one prefix for two rounds with the same system', async () => {
    installLocalStorageMock()
    installLlmTraceStoreForTests(store)
    const system = [{ role: 'system', content: 'fixed' }]
    await appendAgentEvent('s1', 'llm_request', {
      messages: [...system, { role: 'user', content: 'one' }],
    })
    await appendAgentEvent('s1', 'llm_request', {
      messages: [...system, { role: 'user', content: 'two' }],
    })
    const sidecar = await readLlmTrace('s1')
    assert.ok(sidecar)
    assert.equal(sidecar.prefixHash, hashTracePrefix(system))
    assert.deepEqual(sidecar.prefix, system)
    const requests = sidecar.events.filter((event) => event.kind === 'llm_request')
    assert.equal(requests.length, 2)
    assert.equal(requests[1]?.payload.reusedPrefix, true)
    assert.deepEqual(requests[1]?.payload.messages, [{ role: 'user', content: 'two' }])
    const encoded = JSON.stringify(sidecar)
    assert.equal(encoded.split('"role":"system"').length - 1, 1)
  })

  it('keeps 3 sidecars and collapses events before deleting', async () => {
    installLocalStorageMock()
    installLlmTraceStoreForTests(store)
    for (let i = 0; i < 4; i++) {
      await appendAgentEvent(`sess-${i}`, 'tool_call', { name: 'read_file' }, i + 1)
    }
    assert.equal(store.rows.size, 4)
    await groomLlmTraces()
    assert.equal(store.rows.size, 3)
    assert.equal(await readLlmTrace('sess-0'), null)
    assert.ok(await readLlmTrace('sess-1'))
    assert.ok(await readLlmTrace('sess-3'))
  })

  it('collapse cannot restore events', async () => {
    installLocalStorageMock()
    installLlmTraceStoreForTests(store)
    await appendAgentEvent('s2', 'tool_call', { name: 'read_file' })
    await appendAgentEvent('s2', 'llm_request', {
      messages: [{ role: 'user', content: 'hi' }],
    })
    assert.equal(await collapseLlmTrace('s2', 'calls'), 'calls')
    const calls = await readLlmTrace('s2')
    assert.equal(calls?.detailLevel, 'calls')
    assert.equal(calls?.events.some((event) => event.kind === 'tool_call'), false)
    assert.equal(await collapseLlmTrace('s2', 'calls'), 'calls')
    assert.equal(await collapseLlmTrace('s2', 'session'), 'session')
    assert.equal(await readLlmTrace('s2'), null)
  })

  it('keeps write/edit wire arguments when collapsing to calls', async () => {
    installLocalStorageMock()
    installLlmTraceStoreForTests(store)
    await appendAgentEvent('s-wire', 'tool_call', { name: 'write_file' })
    await appendAgentEvent('s-wire', 'llm_request', {
      messages: [{ role: 'user', content: 'hi' }],
    })
    await appendAgentEvent('s-wire', 'tool_result', {
      name: 'write_file',
      isError: true,
      args: { keys: [] },
      wireArguments: '{"path":"a.js"}',
      httpArgPieces: [{ kind: 'string', text: '{"path":"a.js"}' }],
    })
    await appendAgentEvent('s-wire', 'tool_result', {
      name: 'edit_file',
      isError: false,
      args: { path: 'a.js' },
      wireArguments: '{"path":"a.js","old_string":"a","new_string":"b"}',
      httpArgPieces: [
        { kind: 'string', text: '{"path":"a.js","old_string":"a","new_string":"b"}' },
      ],
    })
    await appendAgentEvent('s-wire', 'tool_result', {
      name: 'read_file',
      isError: false,
      args: { path: 'a.js' },
    })
    assert.equal(await collapseLlmTrace('s-wire', 'calls'), 'calls')
    const calls = await readLlmTrace('s-wire')
    assert.equal(calls?.detailLevel, 'calls')
    assert.equal(calls?.events.some((event) => event.kind === 'tool_call'), false)
    const projected = projectCalls(calls!)
    const wireRows = projected.calls.filter((call) => call.kind === 'tool_result')
    assert.equal(wireRows.length, 2)
    const failRow = wireRows.find((call) => call.payload.isError === true)
    const okRow = wireRows.find((call) => call.payload.isError === false)
    assert.equal(failRow?.payload.wireArguments, '{"path":"a.js"}')
    assert.deepEqual(failRow?.payload.httpArgPieces, [
      { kind: 'string', text: '{"path":"a.js"}' },
    ])
    assert.equal(
      okRow?.payload.wireArguments,
      '{"path":"a.js","old_string":"a","new_string":"b"}',
    )
    assert.deepEqual(okRow?.payload.httpArgPieces, [
      { kind: 'string', text: '{"path":"a.js","old_string":"a","new_string":"b"}' },
    ])
    await appendAgentEvent('s-wire', 'tool_result', {
      name: 'edit_file',
      isError: true,
      wireArguments: '{}',
    })
    await appendAgentEvent('s-wire', 'tool_call', { name: 'edit_file' })
    const after = await readLlmTrace('s-wire')
    assert.equal(
      after?.events.filter((event) => event.kind === 'tool_result').length,
      3,
    )
    assert.equal(after?.events.some((event) => event.kind === 'tool_call'), false)
  })

  it('buildSessionStatPayload has no llmTrace', () => {
    const src = readFileSync(new URL('../cloud/sessionStats.ts', import.meta.url), 'utf8')
    assert.doesNotMatch(src, /llmTrace/)
    const payload = buildSessionStatPayload({
      sessionId: 's',
      appId: 'a',
      status: 'completed',
    })
    assert.equal('llmTrace' in payload, false)
  })

  it('feedback attach includes redacted prefix and calls', async () => {
    installLocalStorageMock()
    installLlmTraceStoreForTests(store)
    await appendAgentEvent('sess-1', 'llm_request', {
      messages: [
        { role: 'system', content: 'token=sk-secretvalue' },
        { role: 'user', content: 'hi' },
      ],
    })
    const sidecar = await readLlmTrace('sess-1')
    const snap = attachFeedbackLlmTrace(buildFeedbackSessionSnapshot(inspectorRow()), sidecar)
    assert.ok(snap.llmTrace)
    assert.ok(snap.llmTrace.prefix)
    assert.ok(snap.llmTrace.calls.length)
    const packed = JSON.stringify(snap.llmTrace)
    assert.doesNotMatch(packed, /sk-secretvalue/)
    assert.match(packed, /\[REDACTED\]|prefixHash/)
    const off = buildFeedbackSessionSnapshot(inspectorRow())
    assert.equal(off.llmTrace, undefined)
    const pack = buildUserFeedbackPack({
      category: 'other',
      message: '看一下',
      source: 'session',
      session: snap,
    })
    assert.ok(pack.session?.llmTrace)
    assert.ok(JSON.stringify(pack).length <= USER_FEEDBACK_PACK_MAX_BYTES)
  })

  it('folds image data URLs', () => {
    const folded = foldLlmRequestPayload([
      { role: 'user', content: [{ type: 'image_url', image_url: { url: 'data:image/png;base64,abc' } }] },
    ])
    assert.equal(JSON.stringify(folded.payload).includes('data:image/'), false)
    assert.match(JSON.stringify(folded.payload), /\[image\]/)
  })

  it('reads a native sidecar that is the only on-disk copy', () => {
    const text = [
      JSON.stringify({
        type: 'meta',
        sessionId: 'sess-native-1',
        detailLevel: 'events',
        updatedAt: 10,
        nextSeq: 2,
        prefixHash: 'abc',
        prefix: [{ role: 'system', content: 'fixed' }],
      }),
      JSON.stringify({
        seq: 0,
        kind: 'run_start',
        at: 11,
        payload: { workspaceTag: 'app' },
      }),
      JSON.stringify({
        seq: 1,
        kind: 'llm_request',
        at: 12,
        payload: {
          turn: 1,
          messages: [{ role: 'user', content: 'continue' }],
          reusedPrefix: true,
        },
      }),
    ].join('\n')
    const sidecar = decodeLlmTraceSidecar('sess-native-1', text)
    assert.ok(sidecar)
    assert.equal(sidecar.detailLevel, 'events')
    assert.equal(sidecar.events.length, 2)
    assert.equal(sidecar.prefixHash, 'abc')
    assert.equal((sidecar.events[1]?.payload.messages as { content: string }[])[0]?.content, 'continue')
    const core = readFileSync(
      new URL(
        '../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioAgentCore.kt',
        import.meta.url,
      ),
      'utf8',
    )
    assert.match(core, /StudioAppDisk\.llmTraceFile/)
    assert.match(core, /store\.deleteAllEventLogs/)
    assert.doesNotMatch(core, /store\.eventsFile\(/)
    const native = readFileSync(
      new URL('../studioAgentNative.ts', import.meta.url),
      'utf8',
    )
    assert.match(native, /sessionId: options\.sessionId\.trim\(\)/)
    assert.doesNotMatch(native, /groomLlmTraces\(/)
    const log = readFileSync(new URL('./agentEventLog.ts', import.meta.url), 'utf8')
    assert.match(log, /scheduleGroomLlmTraces\(\)/)
    assert.doesNotMatch(
      log.slice(log.indexOf('async function appendAgentEventUnlocked'), log.indexOf('export async function appendAgentEvent')),
      /await groomUnlocked/,
    )
    const inspector = readFileSync(
      new URL('../../components/SessionInspectorPanel.tsx', import.meta.url),
      'utf8',
    )
    assert.match(inspector, /readLlmTraceForInspector/)
    assert.match(inspector, /llmTraceCandidateIds/)
    assert.doesNotMatch(inspector, /groomLlmTraces\(/)
  })

  it('keeps every concurrent append instead of last-write-wins', async () => {
    installLocalStorageMock()
    const rows = new Map<string, LlmTraceSidecar>()
    installLlmTraceStoreForTests({
      async get(id) {
        const row = rows.get(id)
        return row ? structuredClone(row) : null
      },
      async put(sidecar) {
        await new Promise((resolve) => setTimeout(resolve, 15))
        rows.set(sidecar.sessionId, structuredClone(sidecar))
      },
      async delete(id) {
        rows.delete(id)
      },
      async list() {
        return [...rows.values()].map((row) => structuredClone(row))
      },
    })
    await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        appendAgentEvent('race', 'tool_call', { i }, i + 1),
      ),
    )
    const sidecar = await readLlmTrace('race')
    assert.equal(sidecar?.events.length, 8)
    assert.deepEqual(
      sidecar?.events.map((event) => event.seq),
      [0, 1, 2, 3, 4, 5, 6, 7],
    )
    assert.deepEqual(
      sidecar?.events.map((event) => event.payload.i),
      [0, 1, 2, 3, 4, 5, 6, 7],
    )
  })

  it('inspector read finds a harness sidecar when the row id is live:appId', async () => {
    installLocalStorageMock()
    installLlmTraceStoreForTests(store)
    await appendAgentEvent('hs-keep', 'llm_request', {
      messages: [{ role: 'user', content: 'packing' }],
    })
    assert.equal(await readLlmTrace('live:app-1'), null)
    const found = await readLlmTraceForInspector(['live:app-1', 'hs-keep'])
    assert.equal(found?.sessionId, 'hs-keep')
    const sent = found?.events[0]?.payload.messages as { content: string }[] | undefined
    assert.equal(sent?.[0]?.content, 'packing')
  })

  it('schedules one groom after debounce instead of grooming inline', async () => {
    installLocalStorageMock()
    installLlmTraceStoreForTests(store)
    const calls: number[] = []
    const real = globalThis.setTimeout
    globalThis.setTimeout = ((fn: () => void, ms?: number) => {
      calls.push(ms ?? 0)
      return real(fn, ms)
    }) as typeof setTimeout
    try {
      await appendAgentEvent('g1', 'tool_call', { name: 'read_file' }, 1)
      await appendAgentEvent('g2', 'tool_call', { name: 'read_file' }, 2)
      await appendAgentEvent('g3', 'tool_call', { name: 'read_file' }, 3)
      await appendAgentEvent('g4', 'tool_call', { name: 'read_file' }, 4)
      assert.equal(store.rows.size, 4)
      assert.equal(calls.length, 1)
      assert.equal(calls[0], LLM_TRACE_GROOM_DEBOUNCE_MS)
    } finally {
      globalThis.setTimeout = real
    }
  })

  it('projectCalls drops non-llm events', async () => {
    installLocalStorageMock()
    installLlmTraceStoreForTests(store)
    await appendAgentEvent('s3', 'tool_call', { name: 'read_file' })
    await appendAgentEvent('s3', 'llm_response', { text: 'ok' })
    const projected = projectCalls((await readLlmTrace('s3'))!)
    assert.deepEqual(
      projected.calls.map((call) => call.kind),
      ['llm_response'],
    )
  })

  it('web and native loops attach wireArguments on write/edit tool results', () => {
    const web = readFileSync(new URL('../agent/kernel/runToolLoop.ts', import.meta.url), 'utf8')
    const native = readFileSync(
      new URL(
        '../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioAgentLoopWhile.kt',
        import.meta.url,
      ),
      'utf8',
    )
    assert.match(web, /wireFileToolArguments/)
    assert.match(web, /wireArguments/)
    assert.match(web, /httpArgPieces/)
    assert.match(native, /StudioFileToolShape\.wireArguments/)
    assert.match(native, /wireArguments/)
    assert.match(native, /httpArgPieces/)
  })
})
