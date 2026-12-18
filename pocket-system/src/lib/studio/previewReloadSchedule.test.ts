import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  STUDIO_PREVIEW_RELOAD_DEBOUNCE_MS,
  createStudioPreviewReloadScheduler,
} from './previewReloadSchedule.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('createStudioPreviewReloadScheduler', () => {
  it('coalesces many schedule calls into one trailing bump', () => {
    let now = 0
    const timers = new Map<number, { due: number; fn: () => void }>()
    let nextId = 1
    let bumps = 0
    let reloads = 0
    const nativeCalls: Array<{ appId: string; entry: string }> = []

    const scheduler = createStudioPreviewReloadScheduler({
      bumpReloadToken: () => {
        bumps += 1
      },
      onReload: () => {
        reloads += 1
      },
      reloadNative: (appId, entry) => {
        nativeCalls.push({ appId, entry })
      },
      debounceMs: STUDIO_PREVIEW_RELOAD_DEBOUNCE_MS,
      setTimeoutFn: (fn, ms) => {
        const id = nextId++
        timers.set(id, { due: now + ms, fn })
        return id
      },
      clearTimeoutFn: (id) => {
        timers.delete(id)
      },
    })

    scheduler.schedule({ appId: 'a', entry: 'index.html' })
    scheduler.schedule({ appId: 'a', entry: 'main.js' })
    scheduler.schedule({ appId: 'a', entry: 'styles.css' })
    assert.equal(bumps, 0)
    assert.equal(reloads, 0)
    assert.equal(nativeCalls.length, 0)
    assert.equal(timers.size, 1)

    now += STUDIO_PREVIEW_RELOAD_DEBOUNCE_MS
    for (const row of [...timers.values()]) {
      if (row.due <= now) row.fn()
    }
    timers.clear()

    assert.equal(bumps, 1)
    assert.equal(reloads, 1)
    assert.deepEqual(nativeCalls, [{ appId: 'a', entry: 'styles.css' }])
  })

  it('flush cancels the timer and bumps once immediately', () => {
    let bumps = 0
    const timers = new Map<number, { fn: () => void }>()
    let nextId = 1
    const scheduler = createStudioPreviewReloadScheduler({
      bumpReloadToken: () => {
        bumps += 1
      },
      debounceMs: 400,
      setTimeoutFn: (fn) => {
        const id = nextId++
        timers.set(id, { fn })
        return id
      },
      clearTimeoutFn: (id) => {
        timers.delete(id)
      },
    })

    scheduler.schedule()
    assert.equal(timers.size, 1)
    scheduler.flush()
    assert.equal(timers.size, 0)
    assert.equal(bumps, 1)
    scheduler.flush()
    assert.equal(bumps, 2)
  })

  it('event-port streaming path schedules instead of bumping per write', () => {
    const src = readFileSync(
      join(here, '../../views/studio/agentRun/02-buildEventPorts.ts'),
      'utf8',
    )
    assert.match(src, /reload\.schedule\(/)
    assert.match(src, /previewReload as StudioPreviewReloadScheduler/)
    assert.match(src, /applyMerged/)
    assert.doesNotMatch(src, /setReloadToken\(\(n\) => n \+ 1\)/)
    assert.doesNotMatch(src, /studioAgentPreviewReload\(/)
  })

  it('RunnerFrame rebuilds from files ref, not files identity', () => {
    const src = readFileSync(join(here, '../../components/RunnerFrame.tsx'), 'utf8')
    assert.match(src, /filesRef\.current\s*=\s*files/)
    assert.match(src, /filesRef\.current/)
    assert.doesNotMatch(
      src,
      /void \(async \(\) => \{[\s\S]*?buildRuntimeDocument\(\s*files,/,
    )
    assert.match(src, /buildRuntimeDocument\(\s*filesRef\.current,/)
  })

  it('RunnerFrame skips frameGen when srcdoc bytes are unchanged', () => {
    const src = readFileSync(join(here, '../../components/RunnerFrame.tsx'), 'utf8')
    assert.match(src, /srcdocRef\.current/)
    assert.match(src, /nextDoc === srcdocRef\.current/)
    assert.match(
      src,
      /if \(nextDoc === srcdocRef\.current\) \{[\s\S]*?return[\s\S]*?\}[\s\S]*?setFrameGen/,
    )
  })
})