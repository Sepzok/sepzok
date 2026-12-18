import type { EncodedWav } from './speechBridge.generated.ts'

/** ~400 ms of 16 kHz mono s16le before the first live recognize. */
export const LIVE_ASR_MIN_PCM_BYTES = 16_000 * 2 * 0.4
/** Require ~180 ms of new audio before another live recognize. */
export const LIVE_ASR_GROWTH_PCM_BYTES = 16_000 * 2 * 0.18
export const LIVE_ASR_POLL_MS = 650

export function shouldRecognizeLiveSnapshot(opts: {
  pcmBytes: number
  lastRecognizedPcmBytes: number
  busy: boolean
}): boolean {
  if (opts.busy) return false
  if (opts.pcmBytes < LIVE_ASR_MIN_PCM_BYTES) return false
  if (opts.lastRecognizedPcmBytes <= 0) return true
  return opts.pcmBytes - opts.lastRecognizedPcmBytes >= LIVE_ASR_GROWTH_PCM_BYTES
}

export type LiveAsrWav = Pick<
  EncodedWav,
  'audioBase64' | 'format' | 'sampleRate'
> & { pcmBytes?: number }

export function createLiveAsrPump(opts: {
  snapshot: () => Promise<LiveAsrWav | null>
  recognize: (wav: LiveAsrWav) => Promise<string>
  onPartial: (text: string) => void
  onActivity?: () => void
  intervalMs?: number
}): { start: () => void; stop: () => Promise<void> } {
  let timer: ReturnType<typeof setInterval> | null = null
  let busy = false
  let lastPcm = 0
  let lastHeardPcm = 0
  let stopped = false
  let generation = 0

  const tick = async () => {
    if (stopped || busy) return
    const gen = generation
    busy = true
    try {
      const wav = await opts.snapshot()
      if (stopped || gen !== generation || !wav?.audioBase64) return
      const pcm =
        typeof wav.pcmBytes === 'number' && wav.pcmBytes > 0
          ? wav.pcmBytes
          : Math.max(0, Math.floor(wav.audioBase64.length * 0.75) - 44)
      if (pcm - lastHeardPcm >= LIVE_ASR_GROWTH_PCM_BYTES) {
        lastHeardPcm = pcm
        opts.onActivity?.()
      }
      if (
        !shouldRecognizeLiveSnapshot({
          pcmBytes: pcm,
          lastRecognizedPcmBytes: lastPcm,
          busy: false,
        })
      ) {
        return
      }
      const text = (await opts.recognize(wav)).trim()
      if (stopped || gen !== generation) return
      lastPcm = pcm
      if (text) opts.onPartial(text)
    } catch {
      /* live preview must not surface mid-utterance errors */
    } finally {
      busy = false
    }
  }

  return {
    start() {
      stopped = false
      timer = setInterval(() => {
        void tick()
      }, opts.intervalMs ?? LIVE_ASR_POLL_MS)
      void tick()
    },
    async stop() {
      stopped = true
      generation += 1
      if (timer != null) {
        clearInterval(timer)
        timer = null
      }
      const started = Date.now()
      while (busy && Date.now() - started < 8_000) {
        await new Promise((resolve) => setTimeout(resolve, 20))
      }
    },
  }
}
