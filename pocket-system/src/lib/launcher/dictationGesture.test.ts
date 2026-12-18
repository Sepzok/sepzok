import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  armDictationHold,
  beginDictationPress,
  dictationHoldFingerOf,
  dictationHoldShouldTrackFinger,
  endDictationPress,
  isDictationHoldRelease,
  isDictationShortTap,
} from './dictationGesture.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('dictationGesture', () => {
  it('does not treat finger-down as a tap', () => {
    const press = beginDictationPress()
    assert.equal(press.active, true)
    assert.equal(press.hold, false)
    assert.equal(isDictationHoldRelease(press), false)
    assert.equal(isDictationShortTap(press), false)
  })

  it('treats a released press without hold as a short tap', () => {
    assert.equal(isDictationShortTap(endDictationPress(beginDictationPress())), true)
  })

  it('a hold is never a short tap', () => {
    const armed = armDictationHold()
    assert.equal(armed.hold, true)
    assert.equal(isDictationHoldRelease(armed), true)
    assert.equal(isDictationShortTap(armed), false)
    assert.equal(isDictationShortTap(endDictationPress(armed)), false)
  })

  it('wires the dock so hold starts listen and a short tap shows the hint', () => {
    const dock = readFileSync(join(here, '../../components/LauncherDock.tsx'), 'utf8')
    assert.match(dock, /beginDictationPress\(/)
    assert.match(dock, /armDictationHold\(/)
    assert.match(dock, /endDictationPress\(/)
    assert.match(dock, /isDictationShortTap\(pressRef\.current\)/)
    assert.match(dock, /startDockHoldSession\(\)/)
    assert.match(dock, /endDockHoldSession\(\)/)
    assert.match(dock, /eatFollowingClick\(/)
    assert.match(dock, /onContextMenu/)
    assert.match(dock, /<VoiceHoldCue/)
    assert.match(dock, /heard\.active/)
    assert.match(dock, /heard\.assistantText/)
    assert.match(dock, /heard\.userText/)
    assert.doesNotMatch(dock, /heard\.text/)
    const down = dock.slice(
      dock.indexOf('const onDictationPointerDown'),
      dock.indexOf('const renderSlot'),
    )
    const beforeHoldTimer = down.slice(0, down.indexOf('setTimeout'))
    assert.doesNotMatch(beforeHoldTimer, /startDockHoldSession\(\)/)
    assert.match(down, /pointermove/)
    const cancel = down.slice(down.indexOf('const onCancel'))
    assert.doesNotMatch(cancel, /showDictationHint\(/)
  })

  it('tracks the finger only after the hold arms', () => {
    assert.deepEqual(dictationHoldFingerOf({ clientX: 120, clientY: 780 }), {
      x: 120,
      y: 780,
    })
    assert.equal(dictationHoldShouldTrackFinger(beginDictationPress()), false)
    assert.equal(dictationHoldShouldTrackFinger(armDictationHold()), true)
    assert.equal(
      dictationHoldShouldTrackFinger(endDictationPress(armDictationHold())),
      false,
    )
  })
})
