/**
 * Sync host on-device short reply into gateway sepzok-reply.
 * Never writes sepzok-llm.
 */
import { t } from '../i18n/runtime.ts'
import { hostSlmUsesOnDevice } from '../llm/languageSlots.ts'
import { loadOnDeviceLlmPrefs } from '../llm/ondevice/prefs.ts'
import { protocolWireById } from '../llm/protocolWireRegistry.ts'
import {
  GatewayError,
  ensureNativeGatewayPaired,
  isGatewayPaired,
  upsertGatewayConnection,
} from './client'

export type SyncSlmSkipReason = 'not_paired' | 'slm_not_ready'

export type SyncSlmOutcome =
  | { status: 'ok'; message: string }
  | { status: 'skipped'; reason: SyncSlmSkipReason }
  | { status: 'error'; message: string }

export function slmSyncSkipMessage(reason: SyncSlmSkipReason): string {
  switch (reason) {
    case 'not_paired':
      return t('errors.gateway.syncNotPaired')
    case 'slm_not_ready':
      return t('errors.gateway.syncSlmNotReady')
  }
}

export function resolveSlmSyncPrereq(flags: {
  paired: boolean
  slmReady: boolean
}): { ready: true } | { ready: false; reason: SyncSlmSkipReason } {
  if (!flags.paired) return { ready: false, reason: 'not_paired' }
  if (!flags.slmReady) return { ready: false, reason: 'slm_not_ready' }
  return { ready: true }
}

export async function syncHostSlmToGateway(): Promise<{ ok: true; message: string }> {
  await ensureNativeGatewayPaired()
  if (!isGatewayPaired()) {
    throw new GatewayError(t('errors.gateway.syncNotPaired'))
  }

  const prefs = loadOnDeviceLlmPrefs()
  if (!hostSlmUsesOnDevice(prefs)) {
    throw new GatewayError(t('errors.gateway.syncSlmNotReady'))
  }
  const model = prefs.activeModelId.trim()

  await upsertGatewayConnection({
    id: 'sepzok-reply',
    type: 'http',
    provider: 'ondevice_llm',
    enabled: true,
    label: '本机短答',
    defaultModel: model,
    routes: [
      {
        name: 'chat_completions',
        method: 'POST',
        path: protocolWireById('chat_completions').gatewayPath,
        readOnly: true,
        confirmRequired: false,
        invokeStyle: 'openai_chat',
      },
    ],
  })
  return {
    ok: true,
    message: t('errors.gateway.syncOnDeviceOk', { model }),
  }
}

export async function syncHostSlmToGatewayIfReady(): Promise<SyncSlmOutcome> {
  await ensureNativeGatewayPaired()
  const prereq = resolveSlmSyncPrereq({
    paired: isGatewayPaired(),
    slmReady: hostSlmUsesOnDevice(loadOnDeviceLlmPrefs()),
  })
  if (prereq.ready === false) {
    const { noteSyncSkip } = await import('../capability/kernel.ts')
    noteSyncSkip('sepzok-reply', prereq.reason, slmSyncSkipMessage(prereq.reason))
    return { status: 'skipped', reason: prereq.reason }
  }
  try {
    const sync = await syncHostSlmToGateway()
    const { noteSyncOk } = await import('../capability/kernel.ts')
    noteSyncOk('sepzok-reply')
    return { status: 'ok', message: sync.message }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : t('errors.gateway.syncLlmFailed')
    const { noteSyncError } = await import('../capability/kernel.ts')
    noteSyncError('sepzok-reply', message)
    return { status: 'error', message }
  }
}
