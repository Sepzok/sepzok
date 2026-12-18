import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  buildDiagnosticPack,
  DIAGNOSTIC_PACK_FORMAT,
  DIAGNOSTIC_PACK_MAX_ISSUES,
  DIAGNOSTIC_PACK_STACK_MAX,
  serializeDiagnosticPack,
} from './diagnosticPack.ts'
import {
  clearIssueJournal,
  recordIssue,
} from './issueJournal.ts'
import { markIssuesUploaded } from './uploadCursor.ts'
import { HOST_BACKDROP_PAINT_REPORT_KEY } from '../hostBackdropPaint.ts'
import { clearWebhookUrl, saveWebhookUrl } from './webhookSettings.ts'
import { redactDeep, redactText } from './redact.ts'
import {
  __resetHostPagePerfForTests,
  beginHostPagePerf,
  endHostPagePerf,
} from './hostPagePerf.ts'
import { addHostWork } from './hostWork.ts'
import { resetHostLoadTraceForTests } from './hostLoadTrace.ts'
import {
  recordLlmUserTurn,
  resetLlmUserTurnForTests,
} from '../llm/llmUserTurn.ts'
import { installChannelSlot } from '../capability/query.ts'

const originalLocalStorage = globalThis.localStorage
const originalNavigator = globalThis.navigator

function mockLocalStorage(seed: Record<string, string> = {}) {
  const store = new Map(Object.entries(seed))
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key: string) {
        return store.has(key) ? store.get(key)! : null
      },
      setItem(key: string, value: string) {
        store.set(key, String(value))
      },
      removeItem(key: string) {
        store.delete(key)
      },
      clear() {
        store.clear()
      },
    },
  })
}

afterEach(() => {
  resetLlmUserTurnForTests()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: originalNavigator,
  })
})

describe('redactText', () => {
  it('redacts api keys and sk tokens', () => {
    const out = redactText('apiKey=sk-abcdefghijklmnop password=hunter2')
    assert.doesNotMatch(out, /sk-abcdefghijklmnop/)
    assert.doesNotMatch(out, /hunter2/)
    assert.match(out, /REDACTED/)
  })

  it('strips cloud session storage key names after value redaction', () => {
    const jwt =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyIn0.sig'
    const out = redactText(
      `store: sepzok.cloud.sessionToken=${jwt} pocket.cloud.refreshToken "sepzok.cloud.refreshToken": "${jwt}"`,
    )
    assert.doesNotMatch(
      out,
      /(?:pocket|zaoget|sepzap|sepzok|sepzod)\.cloud\.(sessionToken|refreshToken)/,
    )
    assert.doesNotMatch(out, /eyJhbGci/)
    assert.match(out, /REDACTED/)
    const deep = redactDeep({
      'sepzok.cloud.sessionToken': jwt,
      theme: 'hum',
    }) as { theme?: string }
    assert.equal(deep.theme, 'hum')
    assert.equal('sepzok.cloud.sessionToken' in (deep as object), false)
    assert.doesNotMatch(JSON.stringify(deep), /eyJhbGci/)
  })
})

describe('buildDiagnosticPack', () => {
  it('builds v1 pack without secrets or files', () => {
    mockLocalStorage()
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { userAgent: 'TestAgent/1.0' },
    })
    clearIssueJournal()
    clearWebhookUrl()
    recordIssue({
      kind: 'preview_runtime',
      message: 'Cannot read properties of undefined (reading "a") apiKey=sk-secretvalue123',
      stack: 'at answer (about:srcdoc:1:1)',
      appId: 'app-1',
      appName: 'Quiz',
    })

    const pack = buildDiagnosticPack({
      includeAppMeta: true,
      app: {
        id: 'app-1',
        name: 'Quiz',
        entry: 'index.html',
        description: 'token=should-redact',
      },
      includeTranscript: true,
      messages: [
        {
          id: 'm1',
          role: 'user',
          content: 'hello api_key=super-secret',
          createdAt: Date.now(),
        },
      ],
    })

    assert.equal(pack.format, DIAGNOSTIC_PACK_FORMAT)
    assert.ok(pack.debugProbe)
    assert.equal(typeof pack.debugProbe.journalKB, 'number')
    assert.ok(Array.isArray(pack.debugProbe.tasks))
    assert.ok(Array.isArray(pack.debugProbe.pagePerf))
    assert.equal(pack.summary.issueCount, 1)
    assert.ok(pack.summary.topErrors.length >= 1)
    assert.equal(pack.webhookConfigured, false)
    assert.equal(pack.appMeta?.name, 'Quiz')
    const json = serializeDiagnosticPack(pack)
    assert.doesNotMatch(json, /sk-secretvalue123/)
    assert.doesNotMatch(json, /super-secret/)
    assert.doesNotMatch(json, /"files"/)
    assert.doesNotMatch(json, /https:\/\/hooks/)
  })

  it('records ios platform when the iOS shell bridge is present', () => {
    mockLocalStorage()
    const prevWindow = (globalThis as { window?: unknown }).window
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      writable: true,
      value: { SepzokIos: {} },
    })
    try {
      const pack = buildDiagnosticPack({ issues: [] })
      assert.equal(pack.platform, 'ios')
      assert.equal(pack.channelId, '')
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        writable: true,
        value: prevWindow,
      })
    }
  })

  it('records the shipping channel id when one is installed', () => {
    mockLocalStorage()
    const prevWindow = (globalThis as { window?: unknown }).window
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      writable: true,
      value: { SepzokIos: {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} },
    })
    try {
      installChannelSlot({ profileId: 'ios-intl-store' })
      const pack = buildDiagnosticPack({ issues: [] })
      assert.equal(pack.platform, 'ios')
      assert.equal(pack.channelId, 'ios-intl-store')
    } finally {
      installChannelSlot(null)
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        writable: true,
        value: prevWindow,
      })
    }
  })

  it('records webhookConfigured without embedding url', () => {
    mockLocalStorage()
    saveWebhookUrl('https://hooks.example.com/private-path')
    const pack = buildDiagnosticPack({ issues: [] })
    assert.equal(pack.webhookConfigured, true)
    const json = serializeDiagnosticPack(pack)
    assert.doesNotMatch(json, /private-path/)
    assert.doesNotMatch(json, /hooks\.example\.com/)
  })

  it('aggregateTopErrors weights merged issue.count', () => {
    mockLocalStorage()
    clearIssueJournal()
    clearWebhookUrl()
    const a = recordIssue({
      kind: 'host',
      message: 'repeated failure',
      stack: 'Error: x\n    at answer (about:srcdoc:1:1)',
    })
    recordIssue({
      kind: 'host',
      message: 'repeated failure',
      stack: 'Error: x\n    at answer (about:srcdoc:1:1)',
    })
    recordIssue({
      kind: 'host',
      message: 'repeated failure',
      stack: 'Error: x\n    at answer (about:srcdoc:1:1)',
    })
    assert.equal(a.count, 1)
    const pack = buildDiagnosticPack()
    assert.equal(pack.summary.issueCount, 1)
    assert.equal(pack.summary.topErrors[0]?.count, 3)
  })

  it('caps packed issues, prefers real errors over host noise, truncates stacks', () => {
    mockLocalStorage()
    clearIssueJournal()
    clearWebhookUrl()
    const longStack = `Error: boom\n${'    at frame (x.js:1:1)\n'.repeat(80)}`
    for (let i = 0; i < DIAGNOSTIC_PACK_MAX_ISSUES + 10; i++) {
      recordIssue({
        kind: 'host',
        message: `host noise ${i}`,
        tags: ['host'],
        ts: 1_000 + i,
      })
    }
    recordIssue({
      kind: 'preview_runtime',
      message: 'real crash',
      stack: longStack,
      tags: ['preview'],
      ts: 9_000,
    })
    const pack = buildDiagnosticPack()
    assert.equal(pack.summary.issueCount, DIAGNOSTIC_PACK_MAX_ISSUES + 11)
    assert.equal(pack.issues.length, DIAGNOSTIC_PACK_MAX_ISSUES)
    assert.equal(pack.issues[0]?.message, 'real crash')
    assert.ok((pack.issues[0]?.stack?.length ?? 0) <= DIAGNOSTIC_PACK_STACK_MAX)
    const json = serializeDiagnosticPack(pack)
    assert.doesNotMatch(json, /\n  /)
    assert.ok(json.startsWith('{'))
  })

  it('ranks leftover shell breadcrumbs behind real errors when passed in', () => {
    mockLocalStorage()
    clearIssueJournal()
    clearWebhookUrl()
    const pack = buildDiagnosticPack({
      issues: [
        {
          id: 'issue_crumb',
          ts: 9_000,
          kind: 'shell',
          level: 'debug',
          message: 'popstate',
          tags: ['shell_debug', 'popstate'],
          count: 8,
        },
        {
          id: 'issue_real',
          ts: 1_000,
          kind: 'host',
          level: 'error',
          message: 'real host error',
          tags: ['host'],
          count: 1,
        },
      ],
    })
    assert.equal(pack.issues[0]?.id, 'issue_real')
    assert.equal(pack.issues[1]?.id, 'issue_crumb')
  })

  it('ranks crash-tagged rows ahead of other real errors', () => {
    mockLocalStorage()
    clearIssueJournal()
    clearWebhookUrl()
    recordIssue({
      kind: 'preview_runtime',
      message: 'preview boom',
      tags: ['preview'],
      ts: 9_000,
    })
    recordIssue({
      kind: 'shell',
      message: '前台异常退出：未捕获',
      tags: ['crash', 'dirty_exit'],
      ts: 1_000,
    })
    const pack = buildDiagnosticPack()
    assert.equal(pack.issues[0]?.tags.includes('crash'), true)
    assert.match(pack.issues[0]!.message, /前台异常退出/)
  })

  it('issueScope pending omits already uploaded rows', () => {
    mockLocalStorage()
    clearIssueJournal()
    clearWebhookUrl()
    const sent = recordIssue({
      kind: 'host',
      message: 'already sent',
      ts: 1,
    })
    const fresh = recordIssue({
      kind: 'host',
      message: 'not sent yet',
      ts: 2,
    })
    markIssuesUploaded([sent])
    const all = buildDiagnosticPack()
    assert.equal(all.issues.length, 2)
    const pending = buildDiagnosticPack({ issueScope: 'pending' })
    assert.equal(pending.issues.length, 1)
    assert.equal(pending.issues[0]?.id, fresh.id)
    assert.equal(pending.summary.issueCount, 1)
  })

  it('keeps page work and marks on the uploaded probe', () => {
    mockLocalStorage()
    clearIssueJournal()
    resetHostLoadTraceForTests()
    __resetHostPagePerfForTests()
    beginHostPagePerf({ via: 'tab', from: 'home', to: 'library' })
    addHostWork('library_view', 64)
    addHostWork('icon_svg', 8)
    endHostPagePerf('test')
    const pack = buildDiagnosticPack({ issues: [] })
    const row = pack.debugProbe?.pagePerf?.at(-1)
    assert.ok(row)
    assert.equal(row!.from, 'home')
    assert.equal(row!.to, 'library')
    assert.ok(row!.marks)
    assert.equal(row!.work?.library_view?.max, 64)
    assert.match(row!.workLabel ?? '', /library_view:1\/64/)
    assert.ok(
      (pack.debugProbe?.loadTrace ?? []).some((step) => step.name === 'page'),
    )
    __resetHostPagePerfForTests()
    resetHostLoadTraceForTests()
  })

  it('carries the backdrop paint report as its own section', () => {
    mockLocalStorage({
      [HOST_BACKDROP_PAINT_REPORT_KEY]: JSON.stringify({
        paint: 'inconclusive',
        source: 'probe',
        webview: 131,
        brand: 'vivo',
        model: 'V2145A',
        plateBlurDelta: 2,
        controlDelta: 40,
        attempts: 1,
        ts: 1,
      }),
    })
    const pack = buildDiagnosticPack({ issues: [] })
    assert.equal(pack.backdropPaint?.paint, 'inconclusive')
    assert.equal(pack.backdropPaint?.controlDelta, 40)
    assert.equal(pack.backdropPaint?.brand, 'vivo')
    assert.match(serializeDiagnosticPack(pack), /"backdropPaint":\{/)
  })

  it('backdrop paint section is null before any probe ran', () => {
    mockLocalStorage()
    const pack = buildDiagnosticPack({ issues: [] })
    assert.equal(pack.backdropPaint, null)
  })

  it('attaches a redacted clipped llm user turn, not the chat bubble', () => {
    mockLocalStorage()
    clearIssueJournal()
    const secretTurn =
      'Make a ledger\n\n[User-visible language] UI locale is en.\napiKey=sk-abcdefghijklmnop'
    recordLlmUserTurn(secretTurn)
    const long = `token=sessionToken\n${'x'.repeat(4500)}`
    const pack = buildDiagnosticPack({
      issues: [],
      messages: [
        {
          id: 'm1',
          role: 'user',
          content: '做一个账本',
          createdAt: Date.now(),
        },
      ],
      llmUserTurn: long,
    })
    assert.ok(pack.llmUserTurn)
    assert.doesNotMatch(pack.llmUserTurn!, /做一个账本/)
    assert.doesNotMatch(pack.llmUserTurn!, /sessionToken/)
    assert.ok(pack.llmUserTurn!.length <= 4000)
    assert.match(pack.llmUserTurn!, /REDACTED/)

    const fromSnap = buildDiagnosticPack({ issues: [] })
    assert.match(fromSnap.llmUserTurn ?? '', /Make a ledger/)
    assert.doesNotMatch(fromSnap.llmUserTurn ?? '', /sk-abcdefghijklmnop/)
    assert.doesNotMatch(fromSnap.llmUserTurn ?? '', /做一个账本/)
  })
})
