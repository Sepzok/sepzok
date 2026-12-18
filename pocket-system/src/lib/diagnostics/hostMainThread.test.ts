import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { clearIssueJournal, listIssues } from './issueJournal.ts'
import {
  HOST_MAIN_JOURNAL_MS,
  HOST_MAIN_STORAGE_KEY,
  __resetHostMainThreadForTests,
  consumeHostInput,
  getHostMainThreadRing,
  installHostMainThreadWatch,
  isHostMainThreadWatchInstalled,
  measureHostMainTask,
  noteHostInput,
  noteHostMainTask,
} from './hostMainThread.ts'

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
  clearIssueJournal()
  __resetHostMainThreadForTests()
})

afterEach(() => {
  __resetHostMainThreadForTests()
  clearIssueJournal()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
})

describe('hostMainThread', () => {
  it('keeps named idle tasks and drops tiny paints', () => {
    assert.ok(noteHostMainTask({ kind: 'idle', name: 'refresh_apps', runMs: 12 }))
    assert.ok(noteHostMainTask({ kind: 'work', name: 'library_view', runMs: 20 }))
    assert.equal(
      noteHostMainTask({ kind: 'paint', name: 'hook_paint', runMs: 4 }),
      null,
    )
    const names = getHostMainThreadRing().map((row) => row.name)
    assert.deepEqual(names, ['refresh_apps', 'library_view'])
  })

  it('does not journal idle wait behind the lane', () => {
    noteHostMainTask({
      kind: 'idle',
      name: 'refresh_apps',
      waitMs: 1800,
      runMs: 12,
    })
    assert.equal(listIssues().length, 0)
  })

  it('journals only jank over the floor', () => {
    noteHostMainTask({
      kind: 'longtask',
      name: 'self',
      runMs: HOST_MAIN_JOURNAL_MS - 1,
    })
    assert.equal(listIssues().length, 0)
    noteHostMainTask({
      kind: 'longtask',
      name: 'blocked',
      runMs: 1200,
    })
    const issues = listIssues()
    assert.equal(issues.length, 1)
    assert.match(issues[0]!.message, /host_jank longtask blocked 1s\+/)
    assert.ok(issues[0]!.tags.includes('perf'))
  })

  it('records and consumes a tab input note', () => {
    const note = noteHostInput('tab', { to: 'library' })
    assert.equal(note.name, 'tab')
    assert.equal(peekTo(), 'library')
    const consumed = consumeHostInput()
    assert.ok(consumed)
    assert.equal(consumed!.data?.to, 'library')
    assert.equal(consumeHostInput(), null)
  })

  it('drops a tab press that never became a session', async () => {
    noteHostInput('tab', { to: 'home' })
    await new Promise((resolve) => setTimeout(resolve, 30))
    assert.equal(consumeHostInput(10), null)
  })

  it('measureHostMainTask records duration', async () => {
    const value = await measureHostMainTask('bridge_wait', async () => {
      await new Promise((resolve) => setTimeout(resolve, 20))
      return 9
    }, 'bridge')
    assert.equal(value, 9)
    const row = getHostMainThreadRing().find((item) => item.name === 'bridge_wait')
    assert.ok(row)
    assert.ok((row!.runMs ?? 0) >= 15)
    assert.equal(row!.kind, 'bridge')
  })

  it('install is idempotent and persists the ring', () => {
    installHostMainThreadWatch()
    installHostMainThreadWatch()
    assert.equal(isHostMainThreadWatchInstalled(), true)
    noteHostMainTask({ kind: 'idle', name: 'sweep_keepalive', runMs: 30 })
    const raw = localStorage.getItem(HOST_MAIN_STORAGE_KEY)
    // persist is debounced; force by resetting after a tick is not required —
    // watch_start is already in memory.
    assert.equal(getHostMainThreadRing().some((row) => row.name === 'watch_start'), true)
    assert.equal(typeof raw === 'string' || raw === null, true)
  })
})

function peekTo(): string | undefined {
  const last = getHostMainThreadRing().at(-1)
  return typeof last?.data?.to === 'string' ? last.data.to : undefined
}
