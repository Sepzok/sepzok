import assert from 'node:assert/strict'
import { afterEach, before, describe, it } from 'node:test'
import {
  appendVoiceChatHandoff,
  appendVoiceChatMessage,
  appendVoiceChatUser,
  homeHandoffSeed,
  loadVoiceChatMessages,
  readVoiceChatArchive,
  readVoiceChatCarryOver,
  readVoiceChatRange,
  resetVoiceChatForTests,
  startNewVoiceChatSegment,
  VOICE_CHAT_ARCHIVE_MAX_SEGMENTS,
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

describe('voice chat segments', () => {
  before(() => {
    installLocalStorageMock()
  })

  afterEach(() => {
    memory.clear()
    resetVoiceChatForTests()
  })

  it('new chat archives the current segment and keeps only the last exchange as carry-over', () => {
    appendVoiceChatMessage('user', '第一问', 100)
    appendVoiceChatMessage('assistant', '第一答', 200)
    appendVoiceChatMessage('user', '最后一问', 300)
    appendVoiceChatMessage('assistant', '最后一答', 400)

    assert.equal(startNewVoiceChatSegment(), true)
    assert.deepEqual(loadVoiceChatMessages(), [])

    const archive = readVoiceChatArchive()
    assert.equal(archive.length, 1)
    assert.equal(archive[0]?.startedAt, 100)
    assert.equal(archive[0]?.messages.length, 4)

    const carry = readVoiceChatCarryOver()
    assert.equal(carry?.lastUser, '最后一问')
    assert.equal(carry?.lastAssistant, '最后一答')
  })

  it('new chat with nothing in the current segment is a no-op', () => {
    assert.equal(startNewVoiceChatSegment(), false)
    assert.deepEqual(readVoiceChatArchive(), [])
    assert.equal(readVoiceChatCarryOver(), null)
  })

  it('new chat also archives a segment that only holds the creation handoff row', () => {
    assert.ok(appendVoiceChatHandoff('app-1', 500))
    assert.equal(startNewVoiceChatSegment(), true)
    assert.deepEqual(loadVoiceChatMessages(), [])
    const archive = readVoiceChatArchive()
    assert.equal(archive.length, 1)
    assert.equal(archive[0]?.startedAt, 500)
    assert.equal(archive[0]?.messages[0]?.kind, 'handoff')
  })

  it('archive keeps at most the newest segments', () => {
    for (let i = 0; i < VOICE_CHAT_ARCHIVE_MAX_SEGMENTS + 2; i++) {
      appendVoiceChatUser(`第 ${i} 轮`, undefined)
      startNewVoiceChatSegment()
    }
    const archive = readVoiceChatArchive()
    assert.equal(archive.length, VOICE_CHAT_ARCHIVE_MAX_SEGMENTS)
    assert.ok(archive.every((seg) => seg.messages.length === 1))
  })

  it('handoff is recorded once per app, even after the segment is archived', () => {
    const first = appendVoiceChatHandoff('app-1', 500)
    assert.equal(first?.kind, 'handoff')
    assert.equal(first?.handoffAppId, 'app-1')
    assert.equal(appendVoiceChatHandoff('app-1', 600), null)

    appendVoiceChatUser('另一件事')
    startNewVoiceChatSegment()
    assert.equal(appendVoiceChatHandoff('app-1', 700), null)
    assert.equal(appendVoiceChatHandoff('app-2', 800)?.handoffAppId, 'app-2')
  })

  it('range reads home messages across archive and current, without handoff rows', () => {
    appendVoiceChatMessage('user', 'a', 100)
    appendVoiceChatMessage('assistant', 'b', 200)
    startNewVoiceChatSegment()
    appendVoiceChatMessage('user', 'c', 300)
    appendVoiceChatHandoff('app-1', 350)

    const all = readVoiceChatRange(100, 300)
    assert.deepEqual(all?.map((m) => m.content), ['a', 'b', 'c'])

    const middle = readVoiceChatRange(150, 250)
    assert.deepEqual(middle?.map((m) => m.content), ['b'])
  })

  it('range returns null when the referenced stretch is gone', () => {
    appendVoiceChatMessage('user', 'a', 100)
    assert.equal(readVoiceChatRange(900, 1000), null)
  })

  it('home handoff seed carries the segment start and last exchange', () => {
    appendVoiceChatMessage('user', '先问这个', 1000)
    appendVoiceChatMessage('assistant', '这样答', 1100)
    const { origin, seed } = homeHandoffSeed(2000)
    assert.equal(origin.source, 'home')
    assert.equal(origin.fromAt, 1000)
    assert.equal(origin.handoffAt, 2000)
    assert.equal(seed?.lastUser, '先问这个')
    assert.equal(seed?.lastAssistant, '这样答')
  })

  it('home handoff with an empty thread has no start time but still carries over', () => {
    appendVoiceChatMessage('user', '归档的问题', 100)
    startNewVoiceChatSegment()
    const { origin, seed } = homeHandoffSeed(2000)
    assert.equal(origin.fromAt, undefined)
    assert.equal(seed?.lastUser, '归档的问题')
  })
})
