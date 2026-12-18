/**
 * Hold-to-talk capture for the dock and chat-hold.
 * Recognized speech is handed to `deliver` for the dock cue. It is not stored as a conversation.
 */

import { publishDockHoldHeard } from './dockHoldHeard.ts'
import { createLiveAsrPump } from '../speech/liveListen.ts'
import {
  startWavRecording,
  type EncodedWav,
  type WavRecording,
} from '../speech/speechBridge.generated.ts'

type RecognizeWav = {
  audioBase64: string
  format: string
  sampleRate: number
}

export type DockHoldSessionDeps = {
  voiceAvailable: () => boolean
  recognize: (wav: RecognizeWav) => Promise<string>
  deliver: (text: string) => void
  onUnavailable?: () => void
  startRecording?: () => Promise<WavRecording>
}

let deps: DockHoldSessionDeps | null = null
let open = false
let generation = 0
let unavailableAt = 0
let heard = ''
let rec: WavRecording | null = null
let pump: { stop: () => Promise<void> } | null = null

export function bindDockHoldSession(next: DockHoldSessionDeps | null): void {
  deps = next
}

export function isDockHoldSessionBound(): boolean {
  return deps != null
}

export function isDockHoldSessionOpen(): boolean {
  return open
}

export function resetDockHoldSessionForTests(): void {
  open = false
  generation += 1
  heard = ''
  unavailableAt = 0
  const recording = rec
  rec = null
  const live = pump
  pump = null
  recording?.cancel()
  void live?.stop()
  deps = null
  publishDockHoldHeard({
    userText: '',
    assistantText: '',
    recognizing: false,
    active: false,
  })
}

function clearHeard(): void {
  publishDockHoldHeard({
    userText: '',
    assistantText: '',
    recognizing: false,
    active: false,
  })
}

export function startDockHoldSession(): void {
  if (open) return
  const d = deps
  if (!d?.voiceAvailable()) {
    const now = Date.now()
    if (now - unavailableAt > 1500) {
      unavailableAt = now
      d?.onUnavailable?.()
    }
    return
  }
  generation += 1
  const gen = generation
  open = true
  heard = ''
  publishDockHoldHeard({
    userText: '',
    assistantText: '',
    recognizing: false,
    active: true,
  })
  const begin = d.startRecording ?? startWavRecording
  void (async () => {
    try {
      const recording = await begin()
      if (!open || gen !== generation) {
        recording.cancel()
        return
      }
      rec = recording
      const live = createLiveAsrPump({
        snapshot: () => recording.snapshot(),
        recognize: (wav) => d.recognize(wav),
        onPartial: (text) => {
          if (gen !== generation) return
          heard = text
          publishDockHoldHeard({
            userText: text,
            assistantText: '',
            recognizing: false,
            active: true,
          })
        },
      })
      pump = live
      live.start()
    } catch {
      if (gen !== generation) return
      open = false
      rec = null
      pump = null
      clearHeard()
      d.onUnavailable?.()
    }
  })()
}

export function endDockHoldSession(): void {
  if (!open && !rec && !pump) return
  const gen = generation
  const d = deps
  open = false
  const recording = rec
  const live = pump
  rec = null
  pump = null
  publishDockHoldHeard({
    userText: heard,
    assistantText: '',
    recognizing: true,
    active: true,
  })
  void (async () => {
    await live?.stop().catch(() => undefined)
    let wav: EncodedWav | null = null
    try {
      wav = recording ? await recording.stop() : null
    } catch {
      recording?.cancel()
    }
    if (generation !== gen) return
    let finalText = heard.trim()
    if (wav?.audioBase64 && d) {
      try {
        const text = (await d.recognize(wav)).trim()
        if (text) finalText = text
      } catch {
        /* keep the live partial */
      }
    }
    if (generation !== gen) return
    clearHeard()
    if (finalText && d) {
      d.deliver(finalText)
    }
  })()
}
