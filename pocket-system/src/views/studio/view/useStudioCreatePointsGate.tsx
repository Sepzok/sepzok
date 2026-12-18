import { useMemo } from 'react'
import { PointsGateNotice } from '../../../components/PointsGateNotice.tsx'
import { usePointsGate } from '../../../lib/cloud/usePointsGate.ts'
import { usesOfficialStudioWriter } from '../../../lib/studio/createOffline.ts'
import {
  isReplayExemptFromCreateQuota,
  planCreateSendGate,
} from '../../../lib/studio/planCreateSendGate.ts'
import type { ApiSettings, PocketApp } from '../../../types.ts'
import type { SettingsPage } from '../../../lib/settingsNav.ts'

export { isReplayExemptFromCreateQuota }

export function useStudioCreatePointsGate(input: {
  settings: ApiSettings
  app: PocketApp
  onGoSettings?: (page?: SettingsPage) => void
  emptyFirstCreate: boolean
}) {
  const pointsGate = usePointsGate('create')
  const replayExempt = isReplayExemptFromCreateQuota(input.app)
  const official = !replayExempt && usesOfficialStudioWriter(input.settings)

  const plan = useMemo(
    () =>
      planCreateSendGate({
        official,
        snapshot: pointsGate,
        emptyFirstCreate: input.emptyFirstCreate,
      }),
    [official, pointsGate, input.emptyFirstCreate],
  )

  const notice =
    plan.showNotice ? (
      <PointsGateNotice
        snapshot={pointsGate}
        appId={input.app.id}
        onGoSettings={input.onGoSettings}
      />
    ) : null

  return {
    createSendGateBlocked: plan.blocked,
    createPointsGateNotice: notice,
  }
}