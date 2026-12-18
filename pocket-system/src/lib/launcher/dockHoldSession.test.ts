import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  bindDockHoldSession,
  endDockHoldSession,
  isDockHoldSessionOpen,
  resetDockHoldSessionForTests,
  startDockHoldSession,
} from './dockHoldSession.ts'
import { readDockHoldHeard } from './dockHoldHeard.ts'
import type { WavRecording } from '../../../plugins/speech-capture/web/recordWav.ts'

function fakeRecording(textReady: string): WavRecording {
  return {
    stop: async () => ({
      bytes: new Uint8Array([1]),
      audioBase64: textReady,
      format: 'wav',
      sampleRate: 16000,
      pcmBytes: 8000,
    }),
    cancel: () => {},
    snapshot: async () => null,
    level: async () => 0,
    probe: async () => ({
      sampleRate: 16000,
      detail: 'rms',
      rms: 0,
    }),
    subscribe: async () => ({
      hopMs: 20,
      format: 'f32',
      subscribed: true,
    }),
    unsubscribe: async () => ({ unsubscribed: false }),
  }
}

const here = dirname(fileURLToPath(import.meta.url))

describe('dock hold session', () => {
  afterEach(() => {
    resetDockHoldSessionForTests()
  })

  it('starts, ends and delivers the transcript', async () => {
    let delivered = ''
    bindDockHoldSession({
      voiceAvailable: () => true,
      recognize: async () => '打开记花销',
      deliver: (text) => {
        delivered = text
      },
      startRecording: async () => fakeRecording('wav'),
    })
    startDockHoldSession()
    assert.equal(isDockHoldSessionOpen(), true)
    await new Promise((resolve) => setTimeout(resolve, 20))
    endDockHoldSession()
    assert.equal(isDockHoldSessionOpen(), false)
    for (let i = 0; i < 20 && !delivered; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 15))
    }
    assert.equal(delivered, '打开记花销')
    assert.equal(readDockHoldHeard().active, false)
  })

  it('does not open the mic when voice is unavailable', () => {
    let began = 0
    let unavailable = 0
    bindDockHoldSession({
      voiceAvailable: () => false,
      recognize: async () => '',
      deliver: () => {},
      onUnavailable: () => {
        unavailable += 1
      },
      startRecording: async () => {
        began += 1
        return fakeRecording('x')
      },
    })
    startDockHoldSession()
    assert.equal(isDockHoldSessionOpen(), false)
    assert.equal(began, 0)
    assert.equal(unavailable, 1)
    endDockHoldSession()
    startDockHoldSession()
    assert.equal(began, 0)
  })

  it('starts recording when the finger enters the input hit and ends on release', () => {
    const overlay = readFileSync(
      join(here, '../../components/ChatHoldOverlay.tsx'),
      'utf8',
    )
    const enter = overlay.indexOf("moved.phase === 'voice_armed'")
    const release = overlay.indexOf('chatHoldEndListen(live.target)')
    assert.ok(enter > 0)
    assert.ok(release > enter)
    assert.match(overlay, /chatHoldStartListen\(moved\.target\)/)
    assert.match(overlay, /chatHoldStartListen\(armed\.target\)/)
    assert.match(overlay, /pointerOnBottomInput/)
    assert.match(overlay, /showDragTip/)
    assert.match(overlay, /chatHoldEndListen\(live\.target\)/)
    // Tip only — no fake input sheet; drop is the opened page composer.
    assert.match(overlay, /chat-hold-overlay-tip/)
    assert.doesNotMatch(overlay, /chat-hold-overlay-input-hit/)
    assert.match(overlay, /home-hold-under/)
    assert.match(overlay, /\.host-chat-composer/)
  })
})
