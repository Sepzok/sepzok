import { readStudioAgentRunSource } from '../../../scripts/lib/read-studio-source.mjs'
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

describe('studio host wake wiring', () => {
  it('runAgent keeps the screen on while generating and releases after', () => {
    const src = readStudioAgentRunSource()
    const acquireAt = src.indexOf('await acquireHostDeviceWake()')
    const permissionAt = src.indexOf('await ensureTaskKeepAliveNotificationPermission()', src.indexOf('const userStoppedSend'))
    const early = src.indexOf('preparing = acquireTaskKeepAlive(', permissionAt)
    const paint = src.indexOf('await waitAfterPaint()', src.indexOf('const userStoppedSend'))
    const run = src.indexOf('await runAgent(display', paint)
    const cleanup = src.indexOf('releaseTaskKeepAlive(preparing)', run)
    assert.ok(permissionAt > 0 && early > permissionAt && paint > early)
    assert.ok(run > paint && cleanup > run)
    assert.match(src.slice(run, cleanup), /finally \{\s*(?:\/\/[^\n]*\s*)?$/)
    const keepAliveAt = src.indexOf('keepAliveRef.current = opts.preparing')
    const abortAfterPermission = src.indexOf(
      'if (controller.signal.aborted || stopEpochRef.current !== runEpoch) {',
      src.indexOf('if (!opts?.preparing) await ensureTaskKeepAliveNotificationPermission()'),
    )
    const finallyAt = src.indexOf('} finally {', acquireAt)
    const finallyRelease = src.indexOf(
      'if (abortRef.current === controller)',
      finallyAt,
    )
    const finallyWake = src.indexOf('releaseHostDeviceWake()', finallyRelease)
    const unmountRelease = src.indexOf('releaseHostDeviceWake()')
    assert.ok(keepAliveAt > 0)
    assert.ok(abortAfterPermission > 0)
    assert.ok(abortAfterPermission < keepAliveAt)
    assert.ok(acquireAt > keepAliveAt)
    assert.ok(finallyAt > acquireAt)
    assert.ok(finallyRelease > finallyAt)
    assert.ok(finallyWake > finallyRelease)
    assert.ok(unmountRelease > 0)
    assert.ok(unmountRelease < acquireAt)
    assert.match(src, /from '\.\.\/\.\.\/lib\/deviceHost'/)
    assert.doesNotMatch(src, /settings\.[a-zA-Z]*[Ww]ake/)
    assert.doesNotMatch(src, /常亮/)
    assert.doesNotMatch(src, /nearby_wifi/)
    assert.doesNotMatch(src, /requestHostPermission\('camera'\)/)
    assert.doesNotMatch(src, /requestHostPermission\('microphone'\)/)
    assert.doesNotMatch(src, /requestHostPermission\('location'\)/)
  })
})

it('drops the preparation lease on stop and unmount, and reuses it at handoff', () => {
  const src = readStudioAgentRunSource()
  assert.equal(src.match(/releaseTaskKeepAlive\(preparingRef.current\)/g)?.length, 2)
  assert.match(src, /if \(scope.preparingRef.current === opts\?\.preparing\) scope.preparingRef.current = null/)
  assert.match(src, /if \(opts\?\.preparing\?\.token && !opts.preparing.released\) \{\s+keepAliveRef.current = opts.preparing/)
  assert.match(src, /\.finally\(\(\) => \{\s+releaseTaskKeepAlive\(followHandle\)/)
})

it('reloads the native entry on completion even after the last streamed write was flushed', () => {
  const src = readStudioAgentRunSource()
  assert.match(src, /publishCompletedRun\(stamped\)[\s\S]*?previewReload.flush\(nativeId\s+\? \{ appId: stamped.id, entry: stamped.entry/)
  assert.match(src, /previewReload.flush\(\{ appId: stamped.id, entry: stamped.entry/)
})
