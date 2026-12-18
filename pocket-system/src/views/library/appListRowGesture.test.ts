import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { resolveAppLauncherGesture, shouldSwallowTapAfterPress } from '../../lib/appLauncherGesture.ts'

const here = dirname(fileURLToPath(import.meta.url))

function read(rel: string) {
  return readFileSync(join(here, rel), 'utf8')
}

describe('AppListRow launcher gestures', () => {
  it('wires swipe cancel into shared press gesture', () => {
    const row = read('./AppListRow.tsx')
    assert.match(row, /useAppIconPressGesture/)
    assert.match(row, /swipe\.onPointerMove\(event\) === 'x'\) press\.onPointerCancel/)
    assert.match(row, /press\.onClick\(\)/)
    assert.doesNotMatch(row, /longPress\.consume/)
  })

  it('matches tap-open / long-press-menu contract', () => {
    assert.equal(resolveAppLauncherGesture({ kind: 'tap', selectMode: false }), 'open')
    assert.equal(
      resolveAppLauncherGesture({ kind: 'long-press', selectMode: false }),
      'menu',
    )
    assert.equal(shouldSwallowTapAfterPress({ fired: true, cancelled: false }), true)
  })
})