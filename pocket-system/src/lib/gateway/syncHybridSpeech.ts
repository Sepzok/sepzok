import {
  getCloudApiBase,
  getCloudSessionToken,
  isCloudEnabled,
} from '../cloud/index.ts'
import { t } from '../i18n/runtime.ts'
import {
  selectedOnDeviceAsrPackId,
  selectedOnDeviceTtsPackId,
} from '../speech/speechBridge.generated.ts'
import {
  resolveSpeechGatewayPlan,
  type SpeechRouteMode,
} from '../speech/speechBridge.generated.ts'
import {
  GatewayError,
  isGatewayPaired,
  upsertGatewayConnection,
  upsertGatewayCredential,
} from './client'
import { POCKET_SPEECH_ROUTES, resolveSpeechSyncPrereq, type SyncSpeechOutcome } from './syncSpeech.ts'

export async function syncHybridSpeechToGateway(input: {
  asr: SpeechRouteMode
  tts: SpeechRouteMode
}): Promise<{ ok: true; message: string }> {
  if (!isGatewayPaired()) {
    throw new GatewayError(t('errors.gateway.syncNotPaired'))
  }
  const needsCloud = input.asr === 'cloud' || input.tts === 'cloud'
  let baseUrl = ''
  let credentialRef = ''
  if (needsCloud && isCloudEnabled()) {
    const apiBase = getCloudApiBase()
    const session = getCloudSessionToken()
    if (apiBase && session) {
      baseUrl = `${apiBase.replace(/\/$/, '')}/v1`
      await upsertGatewayCredential('sepzok-speech', {
        type: 'bearer',
        token: session,
      })
      credentialRef = 'sepzok-speech'
    }
  }
  await upsertGatewayConnection({
    id: 'sepzok-speech',
    type: 'http',
    provider: 'zaoget_speech_hybrid',
    enabled: true,
    label: t('settings.speech.gatewayHybridLabel'),
    baseUrl,
    credentialRef,
    speechAsrRoute: input.asr,
    speechTtsRoute: input.tts,
    speechAsrPackId: input.asr === 'ondevice' ? selectedOnDeviceAsrPackId() : '',
    speechTtsPackId: input.tts === 'ondevice' ? selectedOnDeviceTtsPackId() : '',
    routes: POCKET_SPEECH_ROUTES.map((r) => ({ ...r })),
  })
  return {
    ok: true,
    message: t('errors.gateway.syncHybridSpeechOk'),
  }
}

export async function syncPocketSpeechToGatewayIfReady(): Promise<SyncSpeechOutcome> {
  const plan = resolveSpeechGatewayPlan()
  if (!isGatewayPaired()) {
    const { noteSyncSkip } = await import('../capability/kernel.ts')
    noteSyncSkip('sepzok-speech', 'not_paired', 'not_paired')
    return { status: 'skipped', reason: 'not_paired' }
  }

  if (plan.kind === 'cloud') {
    const prereq = resolveSpeechSyncPrereq({
      paired: true,
      cloudEnabled: isCloudEnabled(),
      apiBase: getCloudApiBase(),
      session: getCloudSessionToken(),
    })
    if (prereq.ready === false) {
      const { noteSyncSkip } = await import('../capability/kernel.ts')
      noteSyncSkip('sepzok-speech', prereq.reason, prereq.reason)
      return { status: 'skipped', reason: prereq.reason }
    }
    const { syncHostSpeechToGateway } = await import('./syncSpeech.ts')
    try {
      const sync = await syncHostSpeechToGateway()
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

  if (plan.kind === 'ondevice') {
    const { syncOnDeviceSpeechToGatewayIfReady } = await import('./syncOnDeviceSpeech.ts')
    return syncOnDeviceSpeechToGatewayIfReady()
  }

  try {
    const sync = await syncHybridSpeechToGateway(plan)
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
