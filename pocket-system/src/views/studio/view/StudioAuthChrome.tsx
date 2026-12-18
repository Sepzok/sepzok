import { CapabilityGrantPrompt } from '../../../components/CapabilityGrantPrompt'
import { PortPicker } from '../../../components/PortPicker'
import { settingsPageForCapabilityRequests } from '../../../lib/settingsNav'
import { completePortPicker } from '../../../lib/scene/router'
import { recordAndSoftParts } from '../../../lib/diagnostics/userFacingError'
import type { StudioWorkbenchFeatures } from '../pieces/features.ts'
import type { PocketApp } from '../../../types'
import type { PortCandidate } from '../../../lib/scene/types'
import type { Dispatch, SetStateAction } from 'react'

export function StudioGrantPrompt({
  grantPrompt,
  features,
  grantTarget,
  app,
  setGrantPrompt,
  setGrantTarget,
  onGoSettings,
}: {
  grantPrompt: boolean
  features: StudioWorkbenchFeatures
  grantTarget: PocketApp | null
  app: PocketApp
  setGrantPrompt: (value: boolean) => void
  setGrantTarget: (value: PocketApp | null) => void
  onGoSettings: (page?: string) => void
}) {
  return (
    <>
          {grantPrompt && features.showGrantPrompt ? (
            <CapabilityGrantPrompt
              app={grantTarget ?? app}
              requiredOnly={!grantTarget}
              onDismiss={() => {
                setGrantPrompt(false)
                setGrantTarget(null)
              }}
              onGoSettings={() => {
                const grantApp = grantTarget ?? app
                setGrantPrompt(false)
                setGrantTarget(null)
                onGoSettings(
                  settingsPageForCapabilityRequests(grantApp.requestedCapabilities),
                )
              }}
            />
          ) : null}
    </>
  )
}

export function StudioPortPicker({
  portPicker,
  features,
  app,
  setPortPicker,
  setError,
}: {
  portPicker: { deliveryId: string; candidates: PortCandidate[] } | null
  features: StudioWorkbenchFeatures
  app: PocketApp
  setPortPicker: Dispatch<SetStateAction<{ deliveryId: string; candidates: PortCandidate[] } | null>>
  setError: (message: string, detail?: string) => void
}) {
  return (
    <>
        {portPicker && features.showPortPicker ? (
          <PortPicker
            candidates={portPicker.candidates}
            onCancel={() => setPortPicker(null)}
            onSelect={(c) => {
              const deliveryId = portPicker.deliveryId
              setPortPicker(null)
              void completePortPicker(deliveryId, c.appId, c.portId).catch(
                (err) => {
                  const parts = recordAndSoftParts(err, {
                    kind: 'manual',
                    appId: app.id,
                    appName: app.name,
                    tags: ['port-picker'],
                  })
                  setError(parts.message, parts.detail)
                },
              )
            }}
          />
        ) : null}
    </>
  )
}
