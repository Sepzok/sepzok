import assert from 'node:assert/strict'
import { afterEach, before, describe, it } from 'node:test'
import {
  appendVoiceChatAssistant,
  appendVoiceChatUser,
  isVoiceChatRowId,
  loadVoiceChatMessages,
  resetVoiceChatForTests,
  VOICE_CHAT_MAX_MESSAGES,
  VOICE_CHAT_ROW_ID,
  voiceChatListPreview,
} from './store.ts'

const memory = new Map<string, string>()

function installLocalStorageMock() {
  const store: Storage = {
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
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
    writable: true,
  })
}

describe('voiceChat', () => {
  before(() => {
    installLocalStorageMock()
  })

  afterEach(() => {
    memory.clear()
    resetVoiceChatForTests()
  })

  it('uses a sentinel id that is not an app row', () => {
    assert.equal(isVoiceChatRowId(VOICE_CHAT_ROW_ID), true)
    assert.equal(isVoiceChatRowId('speech-ime'), false)
    assert.equal(isVoiceChatRowId(null), false)
  })

  it('appends user then assistant and exposes a list preview', () => {
    appendVoiceChatUser('打开提醒')
    appendVoiceChatAssistant('好，已记下')
    const rows = loadVoiceChatMessages()
    assert.equal(rows.length, 2)
    assert.equal(rows[0]?.role, 'user')
    assert.equal(rows[1]?.content, '好，已记下')
    assert.equal(voiceChatListPreview()?.preview, '好，已记下')
  })

  it('persists nextSteps on assistant rows only', () => {
    appendVoiceChatUser('你好')
    appendVoiceChatAssistant('在的', ['看看有哪些应用', '新建一个应用'])
    const rows = loadVoiceChatMessages()
    assert.equal(rows[0]?.nextSteps, undefined)
    assert.deepEqual(rows[1]?.nextSteps, ['看看有哪些应用', '新建一个应用'])
  })

  it('does not record blank turns', () => {
    assert.equal(appendVoiceChatUser('   '), null)
    assert.deepEqual(loadVoiceChatMessages(), [])
  })

  it('keeps only the latest cap', () => {
    for (let i = 0; i < VOICE_CHAT_MAX_MESSAGES + 5; i++) {
      appendVoiceChatUser(`第 ${i} 句`)
    }
    const rows = loadVoiceChatMessages()
    assert.equal(rows.length, VOICE_CHAT_MAX_MESSAGES)
    assert.match(rows[0]?.content || '', /第 5 句/)
  })

  it('keeps getSnapshot referentially stable when storage is unchanged', () => {
    const emptyA = loadVoiceChatMessages()
    const emptyB = loadVoiceChatMessages()
    assert.equal(emptyA, emptyB)
    assert.equal(emptyA.length, 0)
    assert.equal(voiceChatListPreview(), voiceChatListPreview())
    assert.equal(voiceChatListPreview(), null)

    appendVoiceChatUser('打开提醒')
    const rowsA = loadVoiceChatMessages()
    const rowsB = loadVoiceChatMessages()
    assert.equal(rowsA, rowsB)
    assert.equal(rowsA.length, 1)
    const previewA = voiceChatListPreview()
    const previewB = voiceChatListPreview()
    assert.equal(previewA, previewB)
    assert.equal(previewA?.preview, '打开提醒')

    appendVoiceChatAssistant('好，已记下')
    const next = loadVoiceChatMessages()
    assert.notEqual(next, rowsA)
    assert.equal(loadVoiceChatMessages(), next)
    assert.equal(voiceChatListPreview(), voiceChatListPreview())
    assert.equal(voiceChatListPreview()?.preview, '好，已记下')
  })
})
