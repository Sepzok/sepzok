import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { clearIssueJournal, listIssues } from './issueJournal.ts'
import {
  __resetAutoUploadStateForTests,
  __setAutoUploadDepsForTests,
} from './autoUpload.ts'
import {
  buildCapabilityTestTags,
  reportCapabilityInvokeFailure,
  reportCapabilityTestFailure,
} from './capabilityTestReport.ts'

const originalLocalStorage = globalThis.localStorage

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

beforeEach(() => {
  mockLocalStorage()
  __resetAutoUploadStateForTests()
  __setAutoUploadDepsForTests({
    canUpload: () => false,
    hasConsent: () => false,
    submit: async () => {},
  })
})

afterEach(() => {
  clearIssueJournal()
  __resetAutoUploadStateForTests()
  __setAutoUploadDepsForTests(null)
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
})

describe('capabilityTestReport', () => {
  it('tags speech TTS settings failures for P0 triage', () => {
    const tags = buildCapabilityTestTags(
      { area: 'speech-tts', source: 'settings', route: 'gateway' },
      'sherpa-onnx 尚未链接',
    )
    assert.ok(tags.includes('speech'))
    assert.ok(tags.includes('tts'))
    assert.ok(tags.includes('capability-test'))
    assert.ok(tags.includes('ondevice'))
  })

  it('records host settings speech test with technical message', () => {
    const rec = reportCapabilityTestFailure(new Error('缺少 text'), {
      area: 'speech-tts',
      source: 'settings',
      route: 'gateway',
      uiMessage: '朗读参数未传到本机引擎',
    })
    assert.ok(rec)
    assert.equal(rec!.kind, 'host')
    assert.equal(rec!.message, '缺少 text')
    assert.ok(rec!.tags.includes('speech'))
    assert.ok(listIssues().some((i) => i.message === '缺少 text'))
  })

  it('keeps native error codes in journal message', () => {
    const rec = reportCapabilityTestFailure(
      new Error('[engine_not_installed] 还没有语音引擎，请先在设置里下载'),
      { area: 'speech-tts', source: 'settings', route: 'gateway' },
    )
    assert.ok(rec)
    assert.match(rec!.message, /\[engine_not_installed\]/)
    assert.ok(rec!.tags.includes('engine_not_installed'))
  })

  it('records demo sepzok-speech invoke with speech tags', () => {
    const rec = reportCapabilityInvokeFailure(
      new Error('sherpa-onnx 尚未链接'),
      {
        appId: 'demo-speech-tts',
        connectionId: 'sepzok-speech',
        routeName: 'speech_synthesis',
        source: 'demo',
      },
    )
    assert.ok(rec)
    assert.ok(rec!.tags.includes('speech'))
    assert.ok(rec!.tags.includes('tts'))
    assert.ok(rec!.tags.includes('sepzok-speech'))
    assert.equal(rec!.appId, 'demo-speech-tts')
  })

  it('records demo sepzok-llm invoke', () => {
    const rec = reportCapabilityInvokeFailure(new Error('缺少对话内容'), {
      connectionId: 'sepzok-llm',
      routeName: 'chat_completions',
    })
    assert.ok(rec)
    assert.ok(rec!.tags.includes('llm'))
    assert.ok(rec!.tags.includes('chat'))
  })

  it('records demo sepzok-reply invoke as llm', () => {
    const rec = reportCapabilityInvokeFailure(new Error('未授权：app:demo → sepzok-reply.chat_completions'), {
      connectionId: 'sepzok-reply',
      routeName: 'chat_completions',
      source: 'demo',
    })
    assert.ok(rec)
    assert.ok(rec!.tags.includes('llm'))
    assert.ok(rec!.tags.includes('chat'))
    assert.ok(rec!.tags.includes('sepzok-reply'))
  })
})

