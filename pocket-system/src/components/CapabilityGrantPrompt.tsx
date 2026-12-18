import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from './Button'
import { Notice } from './Notice'
import { Modal } from './Modal'
import { isGatewayPaired } from '../lib/gateway/client'
import { grantAppRequestedCapabilities } from '../lib/gateway/grantAppRequested'
import {
  clearGrantAutoPromptDismissed,
  noteGrantAutoPromptDismissed,
} from '../lib/capability/grantAutoPrompt.ts'
import { resolveGrantWait } from '../lib/capability/grantWait.ts'
import { grantableNow } from '../lib/capability/hostGrants.ts'
import { isLightAppConnectionId } from '../lib/capability/lightAppInvoke.ts'
import { isHostLocalCapabilityRequest } from '../lib/gateway/grantsCovered'
import { recordAndKeepMessage } from '../lib/diagnostics/userFacingError.ts'
import { declaredRequestedCapabilities } from '../lib/hostCapabilityDeclaration.ts'
import { playerGrantableRequests } from '../lib/player/capabilityFit.ts'
import { isPlayerBuild } from '../lib/player/mode.ts'
import { useT } from '../lib/i18n/react'
import {
  capabilityPlainLabel,
  capabilityRequestKey,
  capabilityRequestLabel,
  currentSpeechGrantModes,
  isLightAppGrantSet,
} from '../lib/studio/capabilityLabels'
import type { PocketApp } from '../types'
import {
  lightAppGrantLabelsEpoch,
  resolveLightAppGrantLabelMap,
  type LightAppGrantLabel,
} from './capabilityGrantPromptDisplay.ts'
import './capability-grant-prompt.css'

interface Props {
  app: PocketApp
  /**
   * Open-time sheet: list only declared rows that are not `optional`.
   * A first-use ask (waitForAppGrant) lists everything the app declared.
   */
  requiredOnly?: boolean
  onDismiss: () => void
  onGoSettings: () => void
}

function labelForLightAppRequest(
  req: { connectionId?: string; capabilities: string[]; provider?: string; description?: string },
  labels: Map<string, LightAppGrantLabel>,
  t: (key: string, params?: Record<string, string>) => string,
): string {
  const hit = labels.get(capabilityRequestKey(req))
  if (hit?.state === 'resolved' && hit.name) return hit.name
  return t('prompts.capabilityGrant.request.lightAppUnknown')
}

export function CapabilityGrantPrompt({
  app,
  requiredOnly,
  onDismiss,
  onGoSettings,
}: Props) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const sheetApp: PocketApp = requiredOnly
    ? {
        ...app,
        requestedCapabilities: declaredRequestedCapabilities(app).filter(
          (req) => !req.optional,
        ),
      }
    : app
  const requested = declaredRequestedCapabilities(sheetApp).filter(
    (req) => !isHostLocalCapabilityRequest(req),
  )
  const scoped = isPlayerBuild()
    ? playerGrantableRequests(requested)
    : requested
  const requests = grantableNow(scoped, isGatewayPaired())
  const lightAppGrant = isLightAppGrantSet(requests)
  const hasLightPeer = requests.some((req) =>
    isLightAppConnectionId(req.connectionId?.trim() || ''),
  )
  const showSettings = !isPlayerBuild() && !lightAppGrant
  const labelsEpoch = useMemo(
    () => (hasLightPeer ? lightAppGrantLabelsEpoch(requests) : ''),
    [hasLightPeer, requests],
  )
  const requestsRef = useRef(requests)
  requestsRef.current = requests
  const [lightLabels, setLightLabels] = useState<Map<string, LightAppGrantLabel>>(
    () => new Map(),
  )
  const [lightLabelsEpoch, setLightLabelsEpoch] = useState('')
  const lightLabelsReady = !hasLightPeer || lightLabelsEpoch === labelsEpoch

  useEffect(() => {
    if (!hasLightPeer || !labelsEpoch) {
      setLightLabels(new Map())
      setLightLabelsEpoch('')
      return
    }
    let cancelled = false
    const epoch = labelsEpoch
    void resolveLightAppGrantLabelMap(requestsRef.current)
      .then((map) => {
        if (cancelled) return
        setLightLabels(map)
        setLightLabelsEpoch(epoch)
      })
      .catch((err) => {
        if (cancelled) return
        setLightLabels(new Map())
        setLightLabelsEpoch(epoch)
        setError(
          recordAndKeepMessage(err, '', { kind: 'host', tags: ['capability-grant'] }),
        )
      })
    return () => {
      cancelled = true
    }
  }, [hasLightPeer, labelsEpoch])

  useEffect(() => {
    if (!requests.length) {
      resolveGrantWait('cancelled')
      onDismiss()
    }
  }, [requests.length, onDismiss])

  if (!requests.length) return null

  const finish = (result: 'granted' | 'cancelled') => {
    if (result === 'cancelled') noteGrantAutoPromptDismissed(app.id)
    else clearGrantAutoPromptDismissed(app.id)
    resolveGrantWait(result)
    onDismiss()
  }

  const grantAll = async () => {
    setBusy(true)
    setError('')
    try {
      await grantAppRequestedCapabilities(sheetApp)
      finish('granted')
    } catch (err) {
      setError(
        recordAndKeepMessage(err, '', { kind: 'host', tags: ['capability-grant'] }),
      )
    } finally {
      setBusy(false)
    }
  }

  const capSep = t('prompts.capabilityGrant.capSeparator')
  const speechModes = currentSpeechGrantModes()

  const resolvedTargetNames = lightAppGrant
    ? requests.map((req) => labelForLightAppRequest(req, lightLabels, t))
    : []
  const distinctTargets = [...new Set(resolvedTargetNames.filter(Boolean))]

  let title: string
  let body: string
  if (lightAppGrant) {
    if (!lightLabelsReady) {
      title = t('prompts.capabilityGrant.invoke.loadingTitle')
      body = t('prompts.capabilityGrant.invoke.loadingBody')
    } else if (requests.length > 1 || distinctTargets.length > 1) {
      title = t('prompts.capabilityGrant.invoke.titleMulti', { appName: app.name })
      body = t('prompts.capabilityGrant.invoke.bodyMulti')
    } else {
      const targetName = resolvedTargetNames[0] ?? t(
        'prompts.capabilityGrant.request.lightAppUnknown',
      )
      title = t('prompts.capabilityGrant.invoke.title', {
        appName: app.name,
        targetName,
      })
      body = t('prompts.capabilityGrant.invoke.body', {
        appName: app.name,
        targetName,
      })
    }
  } else {
    title = t('prompts.capabilityGrant.title')
    body = t('prompts.capabilityGrant.body', { appName: app.name })
  }

  const confirmBlocked = busy || (hasLightPeer && !lightLabelsReady)

  return (
    <Modal
      className="decision-surface capability-grant-prompt-modal"
      title={title}
      confirmLabel={t('prompts.capabilityGrant.confirm')}
      cancelLabel={
        lightAppGrant ? t('prompts.capabilityGrant.deny') : undefined
      }
      busy={busy}
      confirmDisabled={confirmBlocked}
      onCancel={() => finish('cancelled')}
      onConfirm={() => void grantAll()}
      footerStart={
        showSettings ? (
          <Button
            variant="ghost"
            onClick={() => {
              finish('cancelled')
              onGoSettings()
            }}
            disabled={busy}
          >
            {t('prompts.capabilityGrant.goSettings')}
          </Button>
        ) : null
      }
    >
      <p className={lightAppGrant ? 'capability-grant-prompt-lead' : undefined}>
        {body}
      </p>
      <ul className="capability-grant-list">
        {requests.map((req) => (
          <li className="capability-grant-item" key={capabilityRequestKey(req)}>
            <strong>
              {isLightAppConnectionId(req.connectionId?.trim() || '')
                ? lightLabelsReady
                  ? labelForLightAppRequest(req, lightLabels, t)
                  : t('prompts.capabilityGrant.invoke.loadingBody')
                : capabilityRequestLabel(req, t)}
            </strong>
            <span>
              {req.capabilities
                .map((cap) =>
                  isLightAppConnectionId(req.connectionId?.trim() || '') &&
                  cap === 'write'
                    ? t('prompts.capabilityGrant.cap.writeLine')
                    : capabilityPlainLabel(cap, t, speechModes),
                )
                .join(capSep)}
            </span>
          </li>
        ))}
      </ul>
      {error ? <Notice tone="error">{error}</Notice> : null}
    </Modal>
  )
}