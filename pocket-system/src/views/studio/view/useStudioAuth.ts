import { useEffect, useState } from 'react'
import { getApp } from '../../../lib/db'
import { migrateHostCapabilityRequestsOnce } from '../../../lib/migrateHostCapabilityRequests'
import {
  declaredRequestsForAutoCapabilityGrant,
  shouldAutoShowCapabilityGrant,
} from '../../../lib/capability/grantAutoPrompt.ts'
import {
  bindGrantWaitOpener,
  resolveGrantWait,
  unbindGrantWaitOpener,
} from '../../../lib/capability/grantWait.ts'
import { grantableNow } from '../../../lib/capability/hostGrants.ts'
import {
  areRequestedCapabilitiesGranted,
  isLightAppOnlyCapabilityRequests,
} from '../../../lib/gateway/grantsCovered'
import { fetchGatewayConfig, isGatewayPaired } from '../../../lib/gateway/client'
import { syncRequestedHostConnections } from '../../../lib/gateway/syncRequestedHost'
import { syncHostLlmToGatewayIfReady } from '../../../lib/gateway/syncLlm'
import { syncHostWebSearchToGatewayIfReady } from '../../../lib/gateway/syncWebSearch'
import { syncHostSpeechToGatewayIfReady } from '../../../lib/gateway/syncSpeech'
import { getCloudSessionToken, isCloudEnabled } from '../../../lib/cloud/index.ts'
import { recordAndSoftParts } from '../../../lib/diagnostics/userFacingError'
import {
  commitHostOrientationSafe,
  resolveStudioOrientationCommand,
} from '../../../lib/preferredOrientation'
import {
  applyAppStatusBarTheme,
  clearAppStatusBarTheme,
  statusBarThemeFromApp,
} from '../../../lib/statusBarTheme'
import { resolveStudioStatusBarAction } from '../../../lib/studio/studioStatusBar.ts'
import type { CreatePreviewMode } from '../../../lib/studio/createPreviewStack.ts'
import type { useT } from '../../../lib/i18n/react'
import type { StudioWorkbenchFeatures } from '../pieces/features.ts'
import type { PocketApp } from '../../../types'
import type { PortCandidate } from '../../../lib/scene/types'

type Tr = ReturnType<typeof useT>

export function useStudioAuthState() {
  const [grantPrompt, setGrantPrompt] = useState(false)
  const [grantTarget, setGrantTarget] = useState<PocketApp | null>(null)
  const [hostReady, setHostReady] = useState(false)
  const [portPicker, setPortPicker] = useState<{
    deliveryId: string
    candidates: PortCandidate[]
  } | null>(null)
  return {
    grantPrompt,
    setGrantPrompt,
    grantTarget,
    setGrantTarget,
    hostReady,
    setHostReady,
    portPicker,
    setPortPicker,
  }
}

export function useStudioAuthEffects({
  app,
  sessionActive,
  features,
  tr,
  setError,
  previewStack,
  previewMap,
  setGrantPrompt,
  setGrantTarget,
  setHostReady,
}: {
  app: PocketApp
  sessionActive: boolean
  features: StudioWorkbenchFeatures
  tr: Tr
  setError: (message: string, detail?: string) => void
  previewStack: CreatePreviewMode
  previewMap: Record<string, string>
  setGrantPrompt: (value: boolean | ((was: boolean) => boolean)) => void
  setGrantTarget: (value: PocketApp | null) => void
  setHostReady: (value: boolean) => void
}) {
  useEffect(() => {
    if (!sessionActive) {
      setGrantPrompt((was) => {
        if (was) resolveGrantWait('cancelled')
        return false
      })
      setGrantTarget(null)
      return
    }
    const openGrant = (target: PocketApp) => {
      setGrantTarget(target)
      setGrantPrompt(true)
    }
    bindGrantWaitOpener(openGrant)
    return () => unbindGrantWaitOpener(openGrant)
  }, [sessionActive])

  useEffect(() => {
    if (!features.showGrantPrompt) {
      setGrantPrompt(false)
      setHostReady(true)
      return
    }
    let cancelled = false
    void (async () => {
      await migrateHostCapabilityRequestsOnce()
      if (cancelled) return
      const latest = (await getApp(app.id)) || app
      if (cancelled) return
      // Open-auto sheet: declared only. Inferred caps still inject / waitForAppGrant.
      const requests = declaredRequestsForAutoCapabilityGrant(latest)
      const grantNow = grantableNow(
        requests,
        isGatewayPaired(),
      )
      if (!grantNow.length) {
        if (!cancelled) {
          setGrantPrompt(false)
          setHostReady(true)
        }
        return
      }
      const autoOk = shouldAutoShowCapabilityGrant(latest.id)
      if (isLightAppOnlyCapabilityRequests(grantNow)) {
        if (!cancelled) {
          setGrantPrompt(
            autoOk &&
              !areRequestedCapabilitiesGranted(latest.id, grantNow, {
                connections: [],
                grants: [],
              }),
          )
          setHostReady(true)
        }
        return
      }
      if (!isGatewayPaired()) {
        if (!cancelled) {
          setGrantPrompt(
            autoOk &&
              !areRequestedCapabilitiesGranted(latest.id, grantNow, {
                connections: [],
                grants: [],
              }),
          )
          setHostReady(true)
        }
        return
      }
      try {
        await syncRequestedHostConnections(requests)
        if (cancelled) return
        const cfg = await fetchGatewayConfig()
        if (cancelled) return
        setGrantPrompt(
          autoOk &&
            !areRequestedCapabilitiesGranted(latest.id, requests, cfg),
        )
      } catch {
        if (!cancelled) setGrantPrompt(autoOk)
      } finally {
        if (!cancelled) setHostReady(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [app.id, app.requestedCapabilities, features.showGrantPrompt])

  // When Studio opens with gateway ready, sync sepzok-llm; web/speech need cloud.
  useEffect(() => {
    if (!features.showGrantPrompt) return
    if (!isGatewayPaired()) return
    let cancelled = false
    void (async () => {
      const llm = await syncHostLlmToGatewayIfReady()
      const cloudReady = isCloudEnabled() && Boolean(getCloudSessionToken())
      const web = cloudReady
        ? await syncHostWebSearchToGatewayIfReady()
        : undefined
      const speech = cloudReady
        ? await syncHostSpeechToGatewayIfReady()
        : undefined
      if (cancelled) return
      const err = [llm, web, speech].find((x) => x?.status === 'error')
      if (!err || err.status !== 'error') return
      const parts = recordAndSoftParts(err.message || 'gateway sync failed', {
        kind: 'host',
        tags: ['studio', 'gateway-sync'],
        appId: app.id,
        appName: app.name,
      })
      setError(parts.message, parts.detail)
    })()
    return () => {
      cancelled = true
    }
  }, [features.showGrantPrompt, app.id, tr])

  // Studio chrome stays portrait. Landscape lock is RunView standalone only —
  // applying preferredOrientation here rotated the whole SPA and looked blank.
  useEffect(() => {
    if (!features.applyAppChrome || !sessionActive) return
    commitHostOrientationSafe(resolveStudioOrientationCommand(), (err) => {
      console.error('[pocket] preferredOrientation', err)
    })
    return () => {
      commitHostOrientationSafe('clear')
    }
  }, [app.id, app.preferredOrientation, sessionActive, features.applyAppChrome])

  useEffect(() => {
    const action = resolveStudioStatusBarAction({
      applyAppChrome: features.applyAppChrome,
      sessionActive,
      previewStack,
    })
    if (action !== 'apply') {
      if (action === 'restoreHost') clearAppStatusBarTheme()
      return
    }
    const theme = statusBarThemeFromApp({
      themeColor: app.themeColor,
      colorScheme: app.colorScheme,
      indexHtml: previewMap['index.html'] || app.files?.['index.html'],
    })
    try {
      applyAppStatusBarTheme(theme)
    } catch (err) {
      console.error('[pocket] statusBarTheme', err)
      applyAppStatusBarTheme(theme, { preferWeb: true })
    }
    return () => {
      clearAppStatusBarTheme()
    }
  }, [
    app.id,
    app.themeColor,
    app.colorScheme,
    app.files?.['index.html'],
    previewMap['index.html'],
    sessionActive,
    features.applyAppChrome,
    previewStack,
  ])
}
