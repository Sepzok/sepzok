import {
  getCloudApiBase,
  getCloudSessionToken,
  isCloudEnabled,
} from '../cloud/index.ts'
import { t } from '../i18n/runtime.ts'
import {
  GatewayError,
  isGatewayPaired,
  upsertGatewayConnection,
  upsertGatewayCredential,
} from './client'

export const POCKET_SPEECH_ROUTES = [
  {
    name: 'speech_synthesis',
    method: 'POST' as const,
    path: '/speech/tts',
    readOnly: true,
    confirmRequired: false,
    invokeStyle: 'json_body' as const,
  },
  {
    name: 'speech_recognize',
    method: 'POST' as const,
    path: '/speech/asr',
    readOnly: true,
    confirmRequired: false,
    invokeStyle: 'json_body' as const,
  },
]

export type SyncSpeechSkipReason =
  | 'not_paired'
  | 'cloud_disabled'
  | 'not_logged_in'
  | 'missing_api_base'

export type SyncSpeechOutcome =
  | { status: 'ok'; message: string }
  | { status: 'skipped'; reason: SyncSpeechSkipReason }
  | { status: 'error'; message: string }

/** Pure prereq check — exported for unit tests. */
export function resolveSpeechSyncPrereq(flags: {
  paired: boolean
  cloudEnabled: boolean
  apiBase: string | null | undefined
  session: string | null | undefined
}): { ready: true } | { ready: false; reason: SyncSpeechSkipReason } {
  if (!flags.paired) return { ready: false, reason: 'not_paired' }
  if (!flags.cloudEnabled) return { ready: false, reason: 'cloud_disabled' }
  if (!flags.apiBase) return { ready: false, reason: 'missing_api_base' }
  if (!flags.session) return { ready: false, reason: 'not_logged_in' }
  return { ready: true }
}

/**
 * Sync Sepzok cloud speech proxy into gateway `sepzok-speech`.
 * Credential is the cloud session (OpenSpeech key stays on Sepzok cloud).
 */
export async function syncHostSpeechToGateway(): Promise<{
  ok: true
  message: string
}> {
  if (!isGatewayPaired()) {
    throw new GatewayError(t('errors.gateway.syncNotPaired'))
  }
  if (!isCloudEnabled()) {
    throw new GatewayError(t('errors.gateway.syncSpeechCloudDisabled'))
  }
  const apiBase = getCloudApiBase()
  const session = getCloudSessionToken()
  if (!apiBase) {
    throw new GatewayError(t('errors.gateway.syncMissingCloudApiBase'))
  }
  if (!session) {
    throw new GatewayError(t('errors.gateway.syncNotLoggedIn'))
  }

  const baseUrl = `${apiBase.replace(/\/$/, '')}/v1`
  await upsertGatewayCredential('sepzok-speech', {
    type: 'bearer',
    token: session,
  })
  await upsertGatewayConnection({
    id: 'sepzok-speech',
    type: 'http',
    provider: 'zaoget_speech',
    enabled: true,
    label: '豆包语音（随造云 / OpenSpeech）',
    baseUrl,
    credentialRef: 'sepzok-speech',
    routes: POCKET_SPEECH_ROUTES.map((r) => ({ ...r })),
  })

  return {
    ok: true,
    message: t('errors.gateway.syncSpeechOk', { baseUrl }),
  }
}

/** Routes cloud / on-device / hybrid from current speech prefs. */
export async function syncHostSpeechToGatewayIfReady(): Promise<SyncSpeechOutcome> {
  const { syncPocketSpeechToGatewayIfReady } = await import('./syncHybridSpeech.ts')
  return syncPocketSpeechToGatewayIfReady()
}
