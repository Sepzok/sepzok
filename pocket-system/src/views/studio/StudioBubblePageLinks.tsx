import { useT } from '../../lib/i18n/react'
import { useCreateFloors } from '../../lib/studio/createSurfaceBridge.tsx'
import { setCreatePageOpenSource } from '../../lib/studio/createPageOpenSource.ts'
import type { ImPageAction } from '../../lib/studio/imRows.ts'

/** Page links beside the bubble that folds a finished burst of work. */
export function StudioBubblePageLinks({
  actions,
}: {
  actions: readonly ImPageAction[]
}) {
  const tr = useT()
  const floors = useCreateFloors()
  if (actions.length === 0) return null
  return (
    <div className="studio-bubble-page-links" data-testid="bubble-page-links">
      {actions.map(({ action, edition }) => (
        <button
          key={action}
          type="button"
          className="studio-bubble-page-link"
          data-testid={`bubble-open-${action}`}
          data-showcase-anchor={action}
          data-showcase-tier="bubble"
          onClick={(event) => {
            event.stopPropagation()
            setCreatePageOpenSource('manual')
            floors.onRequestPage(action)
          }}
        >
          {action === 'plan'
            ? tr('studio.createIm.viewPlan', { n: edition })
            : tr('studio.createIm.viewPreview', { n: edition })}
        </button>
      ))}
    </div>
  )
}
