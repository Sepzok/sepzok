import type { CapabilityRequest } from '../../types'
import { rewriteOfficialConnectionId } from '../capability/officialConnectionIds.ts'
import type { MessageParams } from '../i18n/types'
import {
  speechAsrRouteMode,
  speechTtsRouteMode,
  type SpeechRouteMode,
} from '../speech/speechBridge.generated.ts'

type TFn = (key: string, params?: MessageParams) => string

/** Injected so grant copy can follow the host ASR/TTS path without reading prefs. */
export type SpeechGrantModes = {
  asr?: SpeechRouteMode
  tts?: SpeechRouteMode
}

const OFFICIAL_HOST_CONNECTION_IDS = new Set([
  'sepzok-speech',
  'sepzok-llm',
  'sepzok-reply',
  'sepzok-web',
])

export function capabilityRequestKey(req: CapabilityRequest): string {
  return `${req.connectionId || ''}|${req.provider || ''}|${req.capabilities.join(',')}`
}

function isOfficialHostConnection(connectionId: string | undefined): boolean {
  return OFFICIAL_HOST_CONNECTION_IDS.has(
    rewriteOfficialConnectionId(connectionId),
  )
}

function isCloudSpeechRoute(mode: SpeechRouteMode | undefined): boolean {
  return mode === 'cloud'
}

export function currentSpeechGrantModes(): SpeechGrantModes {
  return {
    asr: speechAsrRouteMode(),
    tts: speechTtsRouteMode(),
  }
}

export function isLightAppCapabilityRequest(req: {
  connectionId?: string
}): boolean {
  const id = req.connectionId || ''
  return id.startsWith('pkg:') || id.startsWith('light:')
}

export function isLightAppGrantSet(
  requests: readonly { connectionId?: string }[],
): boolean {
  return (
    requests.length > 0 && requests.every((req) => isLightAppCapabilityRequest(req))
  )
}

export function capabilityRequestLabel(req: CapabilityRequest, t: TFn): string {
  if (!isOfficialHostConnection(req.connectionId) && req.description?.trim()) {
    return req.description.trim()
  }
  const connectionId = rewriteOfficialConnectionId(req.connectionId)
  if (connectionId === 'sepzok-llm') {
    return t('prompts.capabilityGrant.request.llm')
  }
  if (connectionId === 'sepzok-reply') {
    return t('prompts.capabilityGrant.request.slm')
  }
  if (connectionId === 'sepzok-speech') {
    return t('prompts.capabilityGrant.request.speech')
  }
  if (connectionId === 'sepzok-web') {
    return t('prompts.capabilityGrant.request.web')
  }
  if (req.provider) {
    return t('prompts.capabilityGrant.request.provider', { provider: req.provider })
  }
  if (req.connectionId) return t('prompts.capabilityGrant.request.connection')
  return t('prompts.capabilityGrant.request.external')
}

export function capabilityPlainLabel(
  cap: string,
  t: TFn,
  modes?: SpeechGrantModes,
): string {
  if (cap === 'speech_recognize' && isCloudSpeechRoute(modes?.asr)) {
    return t('prompts.capabilityGrant.cap.speech_recognize_online')
  }
  if (cap === 'speech_synthesis' && isCloudSpeechRoute(modes?.tts)) {
    return t('prompts.capabilityGrant.cap.speech_synthesis_online')
  }
  const map: Record<string, string> = {
    read: 'prompts.capabilityGrant.cap.read',
    write: 'prompts.capabilityGrant.cap.write',
    call: 'prompts.capabilityGrant.cap.call',
    search: 'prompts.capabilityGrant.cap.search',
    web_search: 'prompts.capabilityGrant.cap.web_search',
    news_headlines: 'prompts.capabilityGrant.cap.news_headlines',
    notify: 'prompts.capabilityGrant.cap.notify',
    chat_completions: 'prompts.capabilityGrant.cap.chat_completions',
    speech_recognize: 'prompts.capabilityGrant.cap.speech_recognize',
    speech_synthesis: 'prompts.capabilityGrant.cap.speech_synthesis',
  }
  const key = map[cap]
  return key ? t(key) : cap
}
