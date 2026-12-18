import { useSyncExternalStore, type ComponentProps, type ReactNode } from 'react'
import { useCompanionBootPending } from '../lib/studio/companionBoot.ts'
import { AgentCompanionCommandStrip } from './AgentCompanionChrome'
import { ContextSheetShell } from './contextSheet/index.ts'
import { agentCompanionApi } from '../lib/studio/agentCompanion.ts'
import {
  getCompanionPageBodiesRevision,
  getCompanionPageBody,
  subscribeCompanionPageBodies,
} from '../lib/studio/companionPageBodies.ts'
import {
  getCompanionPageFoot,
  getCompanionPageFootsRevision,
  subscribeCompanionPageFoots,
} from '../lib/studio/companionPageFoots.ts'

/**
 * A host sheet that shows the active companion stage as one of its faces: the
 * stage's page body in the sheet, the stage's foot and command keys under it.
 * Which package owns the stage is not this component's business.
 */
export function CompanionFaceSheet(props: ComponentProps<typeof ReadyCompanionFaceSheet>) {
  return useCompanionBootPending() ? null : <ReadyCompanionFaceSheet {...props} />
}

function ReadyCompanionFaceSheet({
  label,
  title,
  dismissLabel,
  onDismiss,
  panelClassName,
  testId,
}: {
  label: string
  title?: ReactNode
  dismissLabel: string
  onDismiss: () => void
  panelClassName?: string
  testId?: string
}) {
  const stageId = useSyncExternalStore(
    agentCompanionApi.subscribe,
    () => agentCompanionApi.getActiveStageId(),
    () => null,
  )
  useSyncExternalStore(
    subscribeCompanionPageBodies,
    getCompanionPageBodiesRevision,
    () => 0,
  )
  useSyncExternalStore(
    subscribeCompanionPageFoots,
    getCompanionPageFootsRevision,
    () => 0,
  )
  const stage = stageId ? agentCompanionApi.getStage(stageId) : null
  const body = stage ? getCompanionPageBody(stage.pageId) : null
  const foot = stage ? getCompanionPageFoot(stage.pageId) : null
  return (
    <ContextSheetShell
      label={label}
      title={title}
      dismissLabel={dismissLabel}
      onDismiss={onDismiss}
      panelClassName={panelClassName}
      testId={testId}
      foot={
        <>
          {/* Tabs above composer so the input sits on the sheet bottom edge,
              same foot order as host chat / create (composer last). */}
          <AgentCompanionCommandStrip placement="foot" />
          {foot}
        </>
      }
    >
      {body}
    </ContextSheetShell>
  )
}
