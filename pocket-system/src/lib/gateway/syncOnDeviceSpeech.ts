import { t } from '../i18n/runtime.ts'
import {
  selectedOnDeviceAsrPackId,
  selectedOnDeviceTtsPackId,
} from '../speech/speechBridge.generated.ts'
import {
  GatewayError,
  isGatewayPaired,
  upsertGatewayConnection,
} from './client'
import { POCKET_SPEECH_ROUTES } from './syncSpeech.ts'

/** Pure prereq — on-device speech does not need cloud login. */
export function resolveOnDeviceSpeechSyncPrereq(flags: {
  paired: boolean
}): { ready: true } | { ready: false; reason: 'not_paired' } {
  if (!flags.paired) return { ready: false, reason: 'not_paired' }
  return { ready: true }
}

/**
 * Point sepzok-speech at the on-device engine. No baseUrl, no credential.
 */
export async function syncOnDeviceSpeechToGateway(): Promise<{
  ok: true
  message: string
}> {
  if (!isGatewayPaired()) {
    throw new GatewayError(t('errors.gateway.syncNotPaired'))
  }
  await upsertGatewayConnection({
    id: 'sepzok-speech',
    type: 'http',
    provider: 'ondevice_speech',
    enabled: true,
    label: t('settings.speech.gatewayLabel'),
    baseUrl: '',
    speechAsrRoute: 'ondevice',
    speechTtsRoute: 'ondevice',
    speechAsrPackId: selectedOnDeviceAsrPackId(),
    speechTtsPackId: selectedOnDeviceTtsPackId(),
    routes: POCKET_SPEECH_ROUTES.map((r) => ({ ...r })),
  })
  return {
    ok: true,
    message: t('errors.gateway.syncOnDeviceSpeechOk'),
  }
}

export async function syncOnDeviceSpeechToGatewayIfReady(): Promise<
  | { status: 'ok'; message: string }
  | { status: 'skipped'; reason: 'not_paired' }
  | { status: 'error'; message: string }
> {
  const prereq = resolveOnDeviceSpeechSyncPrereq({ paired: isGatewayPaired() })
  if (prereq.ready === false) {
    const { noteSyncSkip } = await import('../capability/kernel.ts')
    noteSyncSkip('sepzok-speech', prereq.reason, prereq.reason)
    return { status: 'skipped', reason: prereq.reason }
  }
  try {
    const sync = await syncOnDeviceSpeechToGateway()
    const { noteSyncOk } = await import('../capability/kernel.ts')
    noteSyncOk('sepzok-speech')
    return { status: 'ok', message: sync.message }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : t('errors.gateway.syncSpeechFailed')
    const { noteSyncError } = await import('../capability/kernel.ts')
    noteSyncError('sepzok-speech', message)
    return { status: 'error', message }
  }
}
