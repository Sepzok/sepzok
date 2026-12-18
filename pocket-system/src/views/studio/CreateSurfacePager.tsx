import { useLayoutEffect, useRef, type ReactNode } from 'react'
import {
  registerCreatePreviewPane,
  unregisterCreatePreviewPane,
} from '../../lib/studio/previewFloat.ts'
import {
  DEFAULT_CREATE_OCCUPANCY,
  type CreateStageOccupancy,
} from '../../lib/studio/createSurfaces.ts'

/** Main create stage: making process, or the usable preview. Not a peer page. */
export function CreateWorkStage({
  occupancy = DEFAULT_CREATE_OCCUPANCY,
  making = false,
  ask,
  process,
  versionLabel,
}: {
  occupancy?: CreateStageOccupancy
  making?: boolean
  ask?: ReactNode
  process?: ReactNode
  /** Current edition, shown on the preview face only. Out of flow. */
  versionLabel?: string
}) {
  const paneRef = useRef<HTMLDivElement>(null)
  const showWork = occupancy === 'preview'
  const showMaking = occupancy === 'process' && making

  useLayoutEffect(() => {
    const el = paneRef.current
    if (!el) return
    registerCreatePreviewPane(el)
    return () => unregisterCreatePreviewPane(el)
  }, [])

  return (
    <div
      className="studio-create-stage"
      data-testid="create-work-stage"
      data-occupancy={occupancy}
      data-show-work={showWork ? 'true' : 'false'}
    >
      {showMaking ? (
        <div
          className="studio-create-stage-making"
          data-testid="create-stage-making"
        >
          {ask}
          {process ? (
            <div
              className="studio-create-stage-process-log"
              data-testid="create-stage-process-log"
            >
              {process}
            </div>
          ) : null}
        </div>
      ) : null}
      {/* Mac wide: empty desk beside making log. Hidden on phone via CSS. */}
      {showMaking ? (
        <div
          className="studio-create-desk-stage"
          data-testid="create-desk-stage"
          aria-hidden="true"
        />
      ) : null}
      <div
        ref={paneRef}
        className="studio-create-preview-pane"
        data-testid="create-preview-pane"
        hidden={!showWork}
      >
        {versionLabel ? (
          <span
            className="studio-create-preview-version studio-create-plan-version is-static"
            data-testid="create-preview-version"
          >
            {versionLabel}
          </span>
        ) : null}
      </div>
    </div>
  )
}
