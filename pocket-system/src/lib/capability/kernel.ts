/**
 * Host capability kernel.
 *
 * Agent LLM stays on the direct host path (`chatClient.ts`). 官方 sepzok-llm /
 * sepzok-speech invoke 走宿主槽；其它连接仍走网关. Both should show the same
 * readiness — sync skip is a fiber state, not a silent success.
 */
import { runOrWaitBootIdle } from '../hostDockFirst.ts'
import { runWhenHostIdle } from '../hostUiLane.ts'
import { measureHostLoadAsync } from '../diagnostics/hostLoadTrace.ts'
import { reportProcessError } from '../diagnostics/reportProcessError.ts'
import {
  fetchGatewayConfig,
  isGatewayPaired,
  probeGatewayHealth,
} from '../gateway/client'
import { SKIN_CHANGE_EVENT } from '../skin.ts'
import { HOST_HOME_CHANGE_EVENT } from '../hostHome.ts'
import { STUDIO_CHROME_CHANGE_EVENT } from '../studio/chrome.ts'
import { canUseOnDeviceSpeechInfer } from '../speech/speechBridge.generated.ts'
import { resolveSpeechGatewayPlan } from '../speech/speechBridge.generated.ts'
import {
  isOnDeviceAsrReady,
  isOnDeviceTtsReady,
  SPEECH_ONDEVICE_CHANGE_EVENT,
} from '../speech/speechBridge.generated.ts'
import { migrateSlmAppGrantsOnce } from '../gateway/migrateSlmAppGrants.ts'
import { ONDEVICE_LLM_CHANGE_EVENT } from '../llm/ondevice/prefs.ts'
import { PREFER_OFFICIAL_CLOUD_CHANGE_EVENT } from '../cloud/preferOfficialCloud.ts'
import { GATEWAY_FAILURE_CODES } from './errors.ts'
import {
  CAPABILITY_FIBER_EVENT,
  getFiber,
  setFiber,
} from './fiber.ts'
import { collectHostRuntimeInput } from './input.ts'
import { subscribeHostServices } from './hostServices.ts'
import { HOST_PLUGIN_PREFS_EVENT } from './hostPluginPrefs.ts'
import { adoptHostConnections } from './plugins/connections.ts'
import { registerOfficialCapabilityModules } from './modules/index.ts'
import { registerOfficialHostPlugins } from './plugins/registerOfficial.ts'
import { syncBundledGatewayHostPlugins } from './plugins/hostPluginGateway.ts'
import { emitHostPluginChange } from './context.ts'
import { markInitialHostReconcileComplete } from './hostBootstrap.ts'
import { reconcileHostPlugins } from './reconcile.ts'
import { GATEWAY_FIBER_ID, type ConnectionFiber } from './types.ts'

let probing = false

import { pocketSpeechFiberActive } from './connectionOutcome.ts'
export { noteConnectionOutcome } from './connectionOutcome.ts'

function notePocketSpeechFiberFromSelection(): void {
  if (!isGatewayPaired()) return
  const plan = resolveSpeechGatewayPlan()
  if (plan.kind === 'ondevice') {
    if (canUseOnDeviceSpeechInfer()) {
      setFiber('sepzok-speech', { state: 'active', code: 'ondevice' })
      return
    }
    setFiber('sepzok-speech', {
      state: 'pending',
      code: GATEWAY_FAILURE_CODES.sync_skipped,
      reason: 'ondevice_not_ready',
      retryable: true,
    })
    return
  }
  if (plan.kind === 'hybrid') {
    if (pocketSpeechFiberActive()) {
      setFiber('sepzok-speech', { state: 'active', code: 'hybrid' })
    }
    return
  }
  const cur = getFiber('sepzok-speech')
  if (cur?.code === 'ondevice' || cur?.code === 'hybrid') {
    setFiber('sepzok-speech', { state: 'pending', code: 'cloud_pending' })
  }
}

export async function probeGatewayFiber(): Promise<ConnectionFiber> {
  if (!isGatewayPaired()) {
    return setFiber(GATEWAY_FIBER_ID, {
      state: 'pending',
      code: GATEWAY_FAILURE_CODES.not_paired,
      reason: 'not_paired',
      retryable: false,
    })
  }
  if (probing) {
    return (
      getFiber(GATEWAY_FIBER_ID) ||
      setFiber(GATEWAY_FIBER_ID, { state: 'probing', code: 'probing' })
    )
  }
  probing = true
  setFiber(GATEWAY_FIBER_ID, { state: 'probing', code: 'probing' })
  try {
    await probeGatewayHealth()
    notePocketSpeechFiberFromSelection()
    return setFiber(GATEWAY_FIBER_ID, { state: 'active', code: 'ok' })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    if (typeof window !== 'undefined') {
      reportProcessError(err, {
        kind: 'gateway',
        tags: ['fiber', 'health'],
      })
    }
    return setFiber(GATEWAY_FIBER_ID, {
      state: 'failed',
      code: GATEWAY_FAILURE_CODES.health_failed,
      reason: message,
      retryable: true,
    })
  } finally {
    probing = false
  }
}

export function noteSyncSkip(
  connectionId: string,
  reason: string,
  message: string,
): void {
  if (connectionId === 'sepzok-speech' && pocketSpeechFiberActive()) {
    const plan = resolveSpeechGatewayPlan()
    const code =
      plan.kind === 'ondevice'
        ? 'ondevice'
        : plan.kind === 'hybrid'
          ? 'hybrid'
          : 'ok'
    setFiber(connectionId, { state: 'active', code })
    return
  }
  setFiber(connectionId, {
    state: 'pending',
    code: GATEWAY_FAILURE_CODES.sync_skipped,
    reason: `${reason}:${message}`,
    retryable: true,
  })
}

export function noteSyncOk(connectionId: string): void {
  if (connectionId === 'sepzok-speech' && (isOnDeviceAsrReady() || isOnDeviceTtsReady())) {
    setFiber(connectionId, {
      state: 'active',
      code: canUseOnDeviceSpeechInfer() ? 'ondevice' : 'ok',
    })
    return
  }
  setFiber(connectionId, { state: 'active', code: 'ok' })
}

export function noteSyncError(connectionId: string, message: string): void {
  setFiber(connectionId, {
    state: 'failed',
    code: GATEWAY_FAILURE_CODES.invoke_failed,
    reason: message,
    retryable: true,
  })
  if (typeof window !== 'undefined') {
    reportProcessError(new Error(message), {
      kind: 'gateway',
      tags: ['fiber', 'sync-error', connectionId],
    })
  }
}

export { disposeConnectionFiber } from './fiber.ts'

/** First AI / cloud / speech use — probe gateway fiber once the lane is free. */
export function ensureGatewayFiber(): void {
  runOrWaitBootIdle(() => {
    notePocketSpeechFiberFromSelection()
    void probeGatewayFiber()
  }, 'capability_probe')
}

/** Re-probe when the tab is visible or pairing changes (no boot probe). */
export function startCapabilityKernel(): () => void {
  const onVis = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return
    }
    runOrWaitBootIdle(() => {
      void probeGatewayFiber()
    }, 'capability_probe')
  }
  const onChanged = () => {
    runOrWaitBootIdle(() => {
      notePocketSpeechFiberFromSelection()
      void probeGatewayFiber()
    }, 'capability_probe')
  }
  const onSpeechPrefs = () => {
    notePocketSpeechFiberFromSelection()
    runWhenHostIdle(() => {
      reconcileHostPluginsFromCache()
    }, 'plugin_reconcile_speech')
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVis)
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('sepzok-gateway-changed', onChanged)
    window.addEventListener(SPEECH_ONDEVICE_CHANGE_EVENT, onSpeechPrefs)
  }
  return () => {
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVis)
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('sepzok-gateway-changed', onChanged)
      window.removeEventListener(SPEECH_ONDEVICE_CHANGE_EVENT, onSpeechPrefs)
    }
  }
}

export function reconcileHostPluginsFromCache(): void {
  reconcileHostPlugins(collectHostRuntimeInput())
}

async function refreshConnectionsAndReconcile(): Promise<void> {
  if (!isGatewayPaired()) {
    adoptHostConnections([])
    return
  }
  try {
    const cfg = await fetchGatewayConfig()
    adoptHostConnections(cfg.connections ?? [], cfg.grants ?? [])
  } catch {
    reconcileHostPluginsFromCache()
  }
}

let pluginFetchOnce: Promise<void> | null = null

/** First settings AI / studio cloud / speech use — pull gateway connections once. */
export function ensureHostPluginFetch(): Promise<void> {
  if (!pluginFetchOnce) {
    pluginFetchOnce = new Promise((resolve) => {
      runOrWaitBootIdle(() => {
        void measureHostLoadAsync('plugin_fetch', async () => {
          await refreshConnectionsAndReconcile()
          await migrateSlmAppGrantsOnce()
          const { syncHostSlmToGatewayIfReady } = await import(
            '../gateway/syncSlm.ts'
          )
          const { syncHostSpeechToGatewayIfReady } = await import(
            '../gateway/syncSpeech.ts'
          )
          await syncHostSlmToGatewayIfReady()
          await syncHostSpeechToGatewayIfReady()
        }).finally(resolve)
      }, 'plugin_fetch')
    })
  }
  return pluginFetchOnce
}

export function resetHostPluginFetchForTests(): void {
  pluginFetchOnce = null
}

/** Probe gateway fiber, register official plugins, reconcile spaces. */
export function startHostPluginRuntime(): () => void {
  registerOfficialHostPlugins()
  registerOfficialCapabilityModules()
  syncBundledGatewayHostPlugins()
  reconcileHostPluginsFromCache()
  markInitialHostReconcileComplete()
  // Wake chrome-ready subscribers even when the first reconcile is a no-op.
  emitHostPluginChange()
  const stopFiber = startCapabilityKernel()
  const onFetchConnections = () => {
    void refreshConnectionsAndReconcile()
  }
  const onSlmGrantMigration = () => {
    void migrateSlmAppGrantsOnce()
  }
  const onLocalReconcile = () => {
    runWhenHostIdle(() => {
      reconcileHostPluginsFromCache()
    }, 'plugin_reconcile_local')
  }
  const stopServiceWatch = subscribeHostServices(() => {
    runWhenHostIdle(() => {
      reconcileHostPluginsFromCache()
    }, 'plugin_reconcile_services')
  })
  if (typeof window !== 'undefined') {
    window.addEventListener(CAPABILITY_FIBER_EVENT, onLocalReconcile)
    window.addEventListener('sepzok-gateway-changed', onFetchConnections)
    window.addEventListener('sepzok-gateway-changed', onSlmGrantMigration)
    window.addEventListener(ONDEVICE_LLM_CHANGE_EVENT, onSlmGrantMigration)
    window.addEventListener(HOST_HOME_CHANGE_EVENT, onLocalReconcile)
    window.addEventListener(SKIN_CHANGE_EVENT, onLocalReconcile)
    window.addEventListener(STUDIO_CHROME_CHANGE_EVENT, onLocalReconcile)
    window.addEventListener(SPEECH_ONDEVICE_CHANGE_EVENT, onLocalReconcile)
    window.addEventListener(HOST_PLUGIN_PREFS_EVENT, onLocalReconcile)
    window.addEventListener(PREFER_OFFICIAL_CLOUD_CHANGE_EVENT, onLocalReconcile)
  }
  return () => {
    stopServiceWatch()
    stopFiber()
    if (typeof window !== 'undefined') {
      window.removeEventListener(CAPABILITY_FIBER_EVENT, onLocalReconcile)
      window.removeEventListener('sepzok-gateway-changed', onFetchConnections)
      window.removeEventListener('sepzok-gateway-changed', onSlmGrantMigration)
      window.removeEventListener(ONDEVICE_LLM_CHANGE_EVENT, onSlmGrantMigration)
      window.removeEventListener(HOST_HOME_CHANGE_EVENT, onLocalReconcile)
      window.removeEventListener(SKIN_CHANGE_EVENT, onLocalReconcile)
      window.removeEventListener(STUDIO_CHROME_CHANGE_EVENT, onLocalReconcile)
      window.removeEventListener(SPEECH_ONDEVICE_CHANGE_EVENT, onLocalReconcile)
      window.removeEventListener(HOST_PLUGIN_PREFS_EVENT, onLocalReconcile)
      window.removeEventListener(
        PREFER_OFFICIAL_CLOUD_CHANGE_EVENT,
        onLocalReconcile,
      )
    }
  }
}
