const SILENCED =
  typeof globalThis !== 'undefined' &&
  (globalThis as { __sepzokSilenced?: boolean }).__sepzokSilenced === true

function speechSynth(): SpeechSynthesis | null {
  if (SILENCED || typeof window === 'undefined') return null
  const synth = window.speechSynthesis
  return synth && typeof synth.speak === 'function' ? synth : null
}

function clampRate(speed: number | undefined): number {
  const n = typeof speed === 'number' && Number.isFinite(speed) ? speed : 1
  return Math.min(2, Math.max(0.5, n))
}

/** Speak on the device system TTS. Resolves when playback ends or is cancelled. */
export async function speakSystemTts(
  text: string,
  opts: { speed?: number } = {},
): Promise<void> {
  const trimmed = String(text || '').trim()
  if (!trimmed) throw new Error('朗读文本为空')
  const synth = speechSynth()
  if (!synth) throw new Error('系统朗读不可用')

  await new Promise<void>((resolve, reject) => {
    let settled = false
    const finish = (fn: () => void) => {
      if (settled) return
      settled = true
      fn()
    }

    const utterance = new SpeechSynthesisUtterance(trimmed)
    utterance.rate = clampRate(opts.speed)
    utterance.onend = () => finish(() => resolve())
    utterance.onerror = (event) =>
      finish(() =>
        reject(
          new Error(
            event.error && event.error !== 'interrupted'
              ? `系统朗读失败：${event.error}`
              : '系统朗读失败',
          ),
        ),
      )

    synth.cancel()
    synth.speak(utterance)
    if (synth.paused && typeof synth.resume === 'function') {
      synth.resume()
    }
  })
}

export function systemTtsAvailable(): boolean {
  return speechSynth() != null
}