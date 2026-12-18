import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  PREVIEW_PROBE_HOST_SOURCE,
  PREVIEW_PROBE_MAX_COUNT,
  PREVIEW_PROBE_MAX_JSON,
  PREVIEW_PROBE_PREVIEW_SOURCE,
  attachIframePreviewProbe,
  dispatchPreviewProbeMessage,
  getPreviewProbeVersion,
  listPreviewProbes,
  onPreviewProbeMessage,
  parsePreviewProbeMessage,
  postToPreviewProbe,
  previewProbeTransportKind,
  registerPreviewProbe,
  resetPreviewProbesForTests,
  subscribePreviewProbes,
} from './previewProbe.ts'

afterEach(() => {
  resetPreviewProbesForTests()
  delete (globalThis as { window?: unknown }).window
})

type Listener = (event: unknown) => void

/** Minimal window that records listeners, enough for the iframe binding. */
function installFakeWindow(): {
  fire: (type: string, event: unknown) => void
  count: (type: string) => number
} {
  const listeners = new Map<string, Set<Listener>>()
  ;(globalThis as { window?: unknown }).window = {
    addEventListener(type: string, fn: Listener) {
      const set = listeners.get(type) ?? new Set<Listener>()
      set.add(fn)
      listeners.set(type, set)
    },
    removeEventListener(type: string, fn: Listener) {
      listeners.get(type)?.delete(fn)
    },
  }
  return {
    fire: (type, event) => {
      for (const fn of [...(listeners.get(type) ?? [])]) fn(event)
    },
    count: (type) => listeners.get(type)?.size ?? 0,
  }
}

describe('preview probe registry', () => {
  it('lists registered scripts in id order and bumps the version', () => {
    const v0 = getPreviewProbeVersion()
    registerPreviewProbe({ id: 'b.probe', script: 'void 0' })
    registerPreviewProbe({ id: 'a.probe', script: 'void 1' })
    assert.deepEqual(
      listPreviewProbes().map((row) => row.id),
      ['a.probe', 'b.probe'],
    )
    assert.equal(getPreviewProbeVersion(), v0 + 2)
  })

  it('does not bump the version for the same script again', () => {
    registerPreviewProbe({ id: 'a', script: 'void 0' })
    const v = getPreviewProbeVersion()
    registerPreviewProbe({ id: 'a', script: 'void 0' })
    assert.equal(getPreviewProbeVersion(), v)
  })

  it('removes only the script it registered', () => {
    const undoOld = registerPreviewProbe({ id: 'a', script: 'old' })
    registerPreviewProbe({ id: 'a', script: 'new' })
    undoOld()
    assert.equal(listPreviewProbes()[0]?.script, 'new')
  })

  it('notifies subscribers on change', () => {
    let hits = 0
    const off = subscribePreviewProbes(() => {
      hits += 1
    })
    const undo = registerPreviewProbe({ id: 'a', script: 'void 0' })
    undo()
    off()
    registerPreviewProbe({ id: 'b', script: 'void 0' })
    assert.equal(hits, 2)
  })

  it('refuses a bad id, an empty script, and more than the limit', () => {
    assert.throws(() => registerPreviewProbe({ id: 'bad id', script: 'x' }), /id is invalid/)
    assert.throws(() => registerPreviewProbe({ id: 'ok', script: '  ' }), /empty/)
    for (let i = 0; i < PREVIEW_PROBE_MAX_COUNT; i++) {
      registerPreviewProbe({ id: `p${i}`, script: 'x' })
    }
    assert.throws(() => registerPreviewProbe({ id: 'extra', script: 'x' }), /too many/)
  })
})

describe('preview probe messages', () => {
  const ok = { source: PREVIEW_PROBE_PREVIEW_SOURCE, probe: 'a', type: 'pick' }

  it('accepts a well-formed message', () => {
    assert.deepEqual(parsePreviewProbeMessage(ok), ok)
  })

  it('rejects a wrong source, a missing type, a bad probe id, and an oversize body', () => {
    assert.equal(parsePreviewProbeMessage({ ...ok, source: 'other' }), null)
    assert.equal(parsePreviewProbeMessage({ ...ok, type: '' }), null)
    assert.equal(parsePreviewProbeMessage({ ...ok, probe: 'a b' }), null)
    assert.equal(
      parsePreviewProbeMessage({ ...ok, blob: 'x'.repeat(PREVIEW_PROBE_MAX_JSON) }),
      null,
    )
    assert.equal(parsePreviewProbeMessage(null), null)
    assert.equal(parsePreviewProbeMessage('text'), null)
  })

  it('routes to the listeners of that probe only', () => {
    const seen: string[] = []
    const offA = onPreviewProbeMessage('a', (m) => seen.push(`a:${m.type}`))
    onPreviewProbeMessage('b', (m) => seen.push(`b:${m.type}`))
    assert.equal(dispatchPreviewProbeMessage(ok), true)
    assert.equal(dispatchPreviewProbeMessage({ ...ok, probe: 'c' }), false)
    offA()
    assert.equal(dispatchPreviewProbeMessage(ok), false)
    assert.deepEqual(seen, ['a:pick'])
  })
})

describe('preview probe transport', () => {
  it('fails when no preview is bound', () => {
    assert.equal(previewProbeTransportKind(), null)
    assert.equal(postToPreviewProbe('a', { type: 'enter' }), false)
  })

  it('posts through the iframe window and stamps host source and probe id', () => {
    const win = installFakeWindow()
    const sent: unknown[] = []
    const frameWindow = { postMessage: (m: unknown) => sent.push(m) } as unknown as Window
    const detach = attachIframePreviewProbe(() => frameWindow)
    assert.equal(previewProbeTransportKind(), 'iframe')
    assert.equal(postToPreviewProbe('a', { type: 'enter', source: 'spoof', probe: 'z' }), true)
    assert.deepEqual(sent, [{ type: 'enter', source: PREVIEW_PROBE_HOST_SOURCE, probe: 'a' }])

    const seen: string[] = []
    onPreviewProbeMessage('a', (m) => seen.push(m.type))
    const msg = { source: PREVIEW_PROBE_PREVIEW_SOURCE, probe: 'a', type: 'pick' }
    win.fire('message', { source: { other: true }, data: msg })
    assert.deepEqual(seen, [], 'a message from another window is ignored')
    win.fire('message', { source: frameWindow, data: msg })
    assert.deepEqual(seen, ['pick'])

    detach()
    assert.equal(previewProbeTransportKind(), null)
    assert.equal(win.count('message'), 0)
    assert.equal(postToPreviewProbe('a', { type: 'enter' }), false)
  })

  it('refuses an oversize host message', () => {
    installFakeWindow()
    const frameWindow = { postMessage: () => {} } as unknown as Window
    attachIframePreviewProbe(() => frameWindow)
    assert.equal(
      postToPreviewProbe('a', { type: 'x', blob: 'y'.repeat(PREVIEW_PROBE_MAX_JSON) }),
      false,
    )
  })

  it('keeps a newer binding when an older one detaches late', () => {
    installFakeWindow()
    const first = attachIframePreviewProbe(() => ({ postMessage() {} }) as unknown as Window)
    const second = attachIframePreviewProbe(() => ({ postMessage() {} }) as unknown as Window)
    first()
    assert.equal(previewProbeTransportKind(), 'iframe')
    second()
    assert.equal(previewProbeTransportKind(), null)
  })
})
