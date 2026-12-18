import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { FIXTURE_A } from './workspaceCrossing.fixtures.ts'
import {
  maybeRecordWebviewEncodeHeapSample,
  parseStudioHeapCompact,
  recordStudioHeapCompact,
  sampleContainsForbiddenBody,
  STUDIO_HEAP_COMPACT_KIND,
  WEBVIEW_ENCODE_HEAP_SAMPLE_MIN_BYTES,
} from './heapCompact.ts'
import { clearIssueJournal, listIssues } from '../diagnostics/issueJournal.ts'
import { __resetShellDebugRingForTests } from '../diagnostics/shellDebug.ts'

const originalLocalStorage = globalThis.localStorage

function mockLocalStorage() {
  const store = new Map<string, string>()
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
  __resetShellDebugRingForTests()
})

afterEach(() => {
  clearIssueJournal()
  __resetShellDebugRingForTests()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
})

describe('heapCompact journal', () => {
  it('records studio_heap_compact without fixture bodies or auto-upload fields', () => {
    recordStudioHeapCompact({
      type: 'studio_heap_compact',
      used: 80,
      max: 100,
      avail: 20,
      trimLevel: 15,
      released: ['js_files', 'preview_webview'],
      hotCopies: 1,
      runId: 'run-1',
      appId: 'app-1',
      reason: 'loop_heap',
      gate: 'compact',
      javaUsedMB: 90,
      javaMaxMB: 256,
      hotFileChars: 1200,
      encodeUtf8Bytes: 4096,
    })
    const rows = listIssues({ kind: STUDIO_HEAP_COMPACT_KIND })
    assert.equal(rows.length, 1)
    assert.equal(rows[0]?.kind, 'studio_heap_compact')
    assert.equal(rows[0]?.count, 1)
    assert.match(rows[0]?.formatted || '', /"used":80/)
    assert.match(rows[0]?.formatted || '', /"javaUsedMB":90/)
    assert.match(rows[0]?.formatted || '', /"hotFileChars":1200/)
    assert.match(rows[0]?.formatted || '', /"encodeUtf8Bytes":4096/)
    assert.match(rows[0]?.formatted || '', /js_files/)
    assert.ok(
      !sampleContainsForbiddenBody(rows[0]?.formatted || '', [
        FIXTURE_A['index.html'],
        FIXTURE_A['assets/photo.bin'],
      ]),
    )
    assert.ok(!(rows[0]?.formatted || '').includes(FIXTURE_A['index.html']))
    assert.ok(!(rows[0]?.message || '').includes(FIXTURE_A['assets/photo.bin']))
    const parsed = parseStudioHeapCompact({
      type: 'studio_heap_compact',
      gate: 'compact',
      javaUsedMB: 90,
      hotFileChars: 1200,
      encodeUtf8Bytes: 4096,
    })
    assert.equal(parsed.gate, 'compact')
    assert.equal(parsed.javaUsedMB, 90)
    assert.equal(parsed.hotFileChars, 1200)
    assert.equal(parsed.encodeUtf8Bytes, 4096)
    recordStudioHeapCompact({
      type: 'studio_heap_compact',
      used: 82,
      max: 100,
      released: ['js_files'],
      runId: 'run-1',
      appId: 'app-1',
      reason: 'loop_heap',
    })
    const again = listIssues({ kind: STUDIO_HEAP_COMPACT_KIND })
    assert.equal(again.length, 1)
    assert.ok(again[0]!.count >= 2)
  })

  it('records a large installed-WebView encode sample without fixture bodies', () => {
    const g = globalThis as typeof globalThis & {
      window?: { SepzokAndroid?: { memoryInfo: () => string } }
    }
    const prev = g.window
    g.window = {
      SepzokAndroid: {
        memoryInfo: () =>
          JSON.stringify({
            pssMB: 420,
            availMB: 180,
            javaUsedMB: 64,
            javaMaxMB: 256,
            studioHotFileChars: 88,
          }),
      },
    } as NonNullable<typeof g.window>
    try {
      const skipped = maybeRecordWebviewEncodeHeapSample(1024, { nativeShell: true })
      assert.equal(skipped, null)
      const fields = maybeRecordWebviewEncodeHeapSample(
        WEBVIEW_ENCODE_HEAP_SAMPLE_MIN_BYTES + 1,
        { nativeShell: true },
      )
      assert.ok(fields)
      assert.equal(fields?.gate, 'after_encode')
      assert.equal(fields?.encodeUtf8Bytes, WEBVIEW_ENCODE_HEAP_SAMPLE_MIN_BYTES + 1)
      const rows = listIssues({ kind: STUDIO_HEAP_COMPACT_KIND })
      assert.ok((rows[0]?.formatted || '').includes('"encodeUtf8Bytes"'))
      assert.ok(
        !sampleContainsForbiddenBody(rows[0]?.formatted || '', [
          FIXTURE_A['index.html'],
          FIXTURE_A['assets/photo.bin'],
        ]),
      )
      assert.equal(
        maybeRecordWebviewEncodeHeapSample(WEBVIEW_ENCODE_HEAP_SAMPLE_MIN_BYTES + 1, {
          nativeShell: false,
        }),
        null,
      )
    } finally {
      g.window = prev
    }
  })
})
