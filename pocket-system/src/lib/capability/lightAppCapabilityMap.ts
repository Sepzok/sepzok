/**
 * Map light-app requestedCapabilities to host inject spaces for reconcile / catalog.
 * Host-local: sepzok-media → device.media,
 * sepzok-files → runtime.light-app,
 * sepzok-store → runtime.light-app,
 * sepzok-activity → device.activity,
 * sepzok-motion → device.motion,
 * sepzok-shake → device.motion,
 * sepzok-gamepad → gamepad.bridge,
 * sepzok-translate → chat.ondevice + llm.chat (either engine at call time).
 * sepzok-image → image.ondevice (host-local; engine picked at call time).
 * sepzok-ocr → vision.ocr (host-local; host picks the image).
 * sepzok-video → video.edit (host-local; host picks clips).
 */
import type { CapabilityRequest } from '../../types.ts'
import { HOST_SPACES } from './hostSpaces.ts'
import { rewriteOfficialConnectionId } from './officialConnectionIds.ts'

const SPEECH_RECOGNIZE_CAPS = new Set(['speech_recognize', 'record'])
const SPEECH_SYNTH_CAPS = new Set(['speech_synthesis', 'speak'])

function hostSpacesForSpeechRequest(req: CapabilityRequest): string[] {
  const caps = req.capabilities ?? []
  const wantsAsr = caps.some((cap) => SPEECH_RECOGNIZE_CAPS.has(cap))
  const wantsTts = caps.some((cap) => SPEECH_SYNTH_CAPS.has(cap))
  const out: string[] = []
  if (wantsAsr) out.push(HOST_SPACES.speechAsr)
  if (wantsTts) out.push(HOST_SPACES.speechTts)
  if (!out.length) {
    return [HOST_SPACES.speechAsr, HOST_SPACES.speechTts]
  }
  return out
}

const CONNECTION_HOST_SPACES: Record<string, string[]> = {
  'sepzok-llm': [HOST_SPACES.llmChat],
  'sepzok-reply': [HOST_SPACES.chatReply],
  'sepzok-image': [HOST_SPACES.imageOnDevice],
  'sepzok-ocr': [HOST_SPACES.visionOcr],
  'sepzok-video': [HOST_SPACES.videoEdit],
  'sepzok-detect': [HOST_SPACES.visionDetect],
  'sepzok-decision': [HOST_SPACES.decisionEngine],
  'sepzok-camera': [HOST_SPACES.deviceMedia],
  'sepzok-session': [HOST_SPACES.lightApp],
  'sepzok-web': [HOST_SPACES.webSearch, HOST_SPACES.http],
  'sepzok-media': [HOST_SPACES.deviceMedia],
  'sepzok-files': [HOST_SPACES.lightApp],
  'sepzok-store': [HOST_SPACES.lightApp],
  'sepzok-activity': [HOST_SPACES.deviceActivity],
  'sepzok-motion': [HOST_SPACES.deviceMotion],
  'sepzok-shake': [HOST_SPACES.deviceMotion],
  'sepzok-gamepad': [HOST_SPACES.deviceGamepad],
  'sepzok-translate': [HOST_SPACES.chatOnDevice, HOST_SPACES.llmChat],
}

export function hostSpacesForCapabilityRequest(
  req: CapabilityRequest,
): string[] {
  if (req.connectionId) {
    const id = rewriteOfficialConnectionId(req.connectionId)
    if (id === 'sepzok-speech' || id === 'pocket-speech') {
      return hostSpacesForSpeechRequest(req)
    }
    const base = CONNECTION_HOST_SPACES[id]
    if (base?.length) return [...base]
    return [HOST_SPACES.http]
  }
  if (req.provider === 'mcp') {
    return [HOST_SPACES.http]
  }
  return [HOST_SPACES.http]
}

export function hostSpacesForRequestedCapabilities(
  requests: CapabilityRequest[] | undefined,
): string[] {
  if (!requests?.length) return [HOST_SPACES.lightApp]
  const out = new Set<string>([HOST_SPACES.lightApp])
  for (const req of requests) {
    for (const space of hostSpacesForCapabilityRequest(req)) {
      out.add(space)
    }
  }
  return [...out]
}

const TRANSLATE_ENGINE_SPACES = new Set<string>([
  HOST_SPACES.chatOnDevice,
  HOST_SPACES.llmChat,
])

/** Instance / blocking spaces: sepzok-translate engines are picked at call time. */
export function hostSpacesForLightAppRuntime(
  requests: CapabilityRequest[] | undefined,
): string[] {
  return hostSpacesForRequestedCapabilities(requests).filter((space) => {
    if (!TRANSLATE_ENGINE_SPACES.has(space)) return true
    return Boolean(
      requests?.some(
        (req) =>
          rewriteOfficialConnectionId(req.connectionId) !== 'sepzok-translate' &&
          hostSpacesForCapabilityRequest(req).includes(space),
      ),
    )
  })
}

export function lightAppInstancePluginId(appId: string): string {
  return `app:${appId}`
}

/** Instance-unique port space (scene wires resolve appId via slot binding). */
export function lightAppPortSpace(appId: string, portId: string): string {
  return `app.port.${appId}.${portId}`
}
