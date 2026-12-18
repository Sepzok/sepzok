import {
  openHostAppSettings,
  requestHostPermission,
} from '../../../src/lib/hostPermissions.ts'
import {
  parseSpeechProviderKind,
  resolveSpeechProvidersView,
  selectSpeechProvider,
} from '../../../src/lib/speech/hostSpeechPrefs.ts'
import { buildTtsEmotionsView, selectTtsEmotion } from '../../../src/lib/speech/ttsEmotions.ts'
import { resolveTtsSpeakersView, selectTtsSpeaker } from '../../../src/lib/speech/ttsSpeakers.ts'
import { loadSpeechTestCatalog } from '../../../src/lib/speech/hostSpeechTest.ts'
import { playFirstAutoSpeechCue } from '../../../src/lib/speech/micOpenSfx.ts'
import { startWavRecording, type WavRecording } from './recordWav.ts'
import {
  normalizeProbeOpts,
  normalizeSubscribeOpts,
  type SpeechRecordChunk,
} from '../../../src/lib/speech/speechRecordProbe.ts'

const sessions = new Map<string, WavRecording>()
let startEpoch = 0
let startTail: Promise<void> = Promise.resolve()
/** Active stream subscriber session → emit into the light-app iframe. */
const streamEmitters = new Map<
  string,
  (chunk: SpeechRecordChunk) => void
>()

export type SpeechRecordMethod =
  | 'start'
  | 'stop'
  | 'cancel'
  | 'snapshot'
  | 'level'
  | 'probe'
  | 'subscribe'
  | 'unsubscribe'
  | 'openSettings'
  | 'requestPermission'
  | 'getSpeechProviders'
  | 'selectSpeechProvider'
  | 'getSpeakers'
  | 'selectSpeaker'
  | 'getEmotions'
  | 'selectEmotion'

export interface SpeechRecordRequest {
  source: 'sepzok-speech-record'
  type: 'request'
  id: number
  method: SpeechRecordMethod
  params?: Record<string, unknown>
}

export type SpeechRecordStartFn = () => Promise<WavRecording>

export function isSpeechRecordRequest(
  data: unknown,
): data is SpeechRecordRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as SpeechRecordRequest
  return (
    d.source === 'sepzok-speech-record' &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string'
  )
}

function sessionIdOf(req: SpeechRecordRequest): string {
  return String(req.params?.sessionId || '')
}

function cancelLeftoverSessions(): void {
  for (const [id, rec] of sessions) {
    try {
      void rec.unsubscribe?.()
    } catch {
      /* ignore */
    }
    streamEmitters.delete(id)
    try {
      rec.cancel()
    } catch {
      /* ignore */
    }
  }
  sessions.clear()
}

/** Stop live captures and invalidate in-flight start() (RunnerFrame unmount). */
export function cancelAllSpeechRecordSessions(): void {
  startEpoch += 1
  cancelLeftoverSessions()
}

export async function handleSpeechRecordRequest(
  req: SpeechRecordRequest,
  deps: {
    startWavRecording?: SpeechRecordStartFn
    sceneKey?: string
    /** Forward L4 chunks into the light-app iframe. */
    emitChunk?: (chunk: SpeechRecordChunk) => void
  } = {},
): Promise<unknown> {
  const start = deps.startWavRecording ?? startWavRecording
  switch (req.method) {
    case 'start': {
      const epoch = ++startEpoch
      const run = startTail.then(async () => {
        if (epoch !== startEpoch) throw new Error('录音已取消')
        cancelLeftoverSessions()
        playFirstAutoSpeechCue(deps.sceneKey)
        const rec = await start()
        if (epoch !== startEpoch) {
          try {
            rec.cancel()
          } catch {
            /* ignore */
          }
          throw new Error('录音已取消')
        }
        const sessionId = crypto.randomUUID()
        sessions.set(sessionId, rec)
        return { sessionId }
      })
      startTail = run.then(
        () => undefined,
        () => undefined,
      )
      return run
    }
    case 'stop': {
      const id = sessionIdOf(req)
      const rec = sessions.get(id)
      if (!rec) throw new Error('没有进行中的录音')
      sessions.delete(id)
      streamEmitters.delete(id)
      try {
        await rec.unsubscribe?.()
      } catch {
        /* ignore */
      }
      const wav = await rec.stop()
      return {
        audioBase64: wav.audioBase64,
        format: wav.format,
        sampleRate: wav.sampleRate,
      }
    }
    case 'cancel': {
      const id = sessionIdOf(req)
      const rec = sessions.get(id)
      sessions.delete(id)
      streamEmitters.delete(id)
      try {
        await rec?.unsubscribe?.()
      } catch {
        /* ignore */
      }
      rec?.cancel()
      return { cancelled: true }
    }
    case 'snapshot': {
      const id = sessionIdOf(req)
      const rec = sessions.get(id)
      if (!rec) throw new Error('没有进行中的录音')
      const wav = await rec.snapshot()
      if (!wav?.audioBase64) {
        return {
          audioBase64: '',
          format: 'wav',
          sampleRate: 16_000,
          pcmBytes: 0,
        }
      }
      return {
        audioBase64: wav.audioBase64,
        format: wav.format,
        sampleRate: wav.sampleRate,
        pcmBytes: wav.pcmBytes,
      }
    }
    case 'level': {
      const id = sessionIdOf(req)
      const rec = sessions.get(id)
      if (!rec) throw new Error('没有进行中的录音')
      try {
        const rms = await rec.level()
        return { rms: typeof rms === 'number' && rms > 0 ? rms : 0 }
      } catch {
        // Older hosts without level stay silent instead of failing the meter.
        return { rms: 0 }
      }
    }
    case 'probe': {
      const id = sessionIdOf(req)
      const rec = sessions.get(id)
      if (!rec) throw new Error('没有进行中的录音')
      if (typeof rec.probe !== 'function') {
        throw new Error('当前宿主不支持 probe')
      }
      const opts = normalizeProbeOpts(req.params)
      return rec.probe({
        ...req.params,
        detail: opts.detail,
        length: opts.length,
        barCount: opts.barCount,
      })
    }
    case 'subscribe': {
      const id = sessionIdOf(req)
      const rec = sessions.get(id)
      if (!rec) throw new Error('没有进行中的录音')
      if (typeof rec.subscribe !== 'function') {
        throw new Error('当前宿主不支持录音流订阅')
      }
      if (streamEmitters.has(id)) {
        throw new Error('录音流已有订阅，请先退订')
      }
      const emit = deps.emitChunk
      if (typeof emit !== 'function') {
        throw new Error('当前预览未接录音流推送')
      }
      const opts = normalizeSubscribeOpts(req.params)
      const started = await rec.subscribe(
        { ...req.params, hopMs: opts.hopMs, format: opts.format },
        (chunk) => {
          emit({
            source: 'sepzok-speech-record',
            type: 'chunk',
            sessionId: id,
            ...chunk,
          })
        },
      )
      streamEmitters.set(id, emit)
      return started
    }
    case 'unsubscribe': {
      const id = sessionIdOf(req)
      const rec = sessions.get(id)
      streamEmitters.delete(id)
      if (!rec || typeof rec.unsubscribe !== 'function') {
        return { unsubscribed: false }
      }
      return rec.unsubscribe()
    }
    case 'openSettings':
      return { opened: openHostAppSettings() }
    case 'requestPermission': {
      const name = String(req.params?.name || 'microphone')
      if (name !== 'microphone') {
        throw new Error('轻应用录音桥仅支持 microphone')
      }
      return requestHostPermission('microphone')
    }
    case 'getSpeechProviders':
      return resolveSpeechProvidersView(parseSpeechProviderKind(req.params?.kind))
    case 'selectSpeechProvider':
      return selectSpeechProvider(
        parseSpeechProviderKind(req.params?.kind),
        String(req.params?.pluginId || ''),
      )
    case 'getSpeakers':
      return resolveTtsSpeakersView({ loadCatalog: loadSpeechTestCatalog })
    case 'selectSpeaker':
      return selectTtsSpeaker(String(req.params?.speakerId || req.params?.id || ''), {
        catalog: await loadSpeechTestCatalog(),
      })
    case 'getEmotions':
      return buildTtsEmotionsView()
    case 'selectEmotion':
      return selectTtsEmotion(String(req.params?.emotionId || req.params?.id || ''))
    default:
      throw new Error(`未知录音方法：${String((req as SpeechRecordRequest).method)}`)
  }
}

export function resetSpeechRecordSessionsForTest(): void {
  cancelAllSpeechRecordSessions()
  startTail = Promise.resolve()
}
