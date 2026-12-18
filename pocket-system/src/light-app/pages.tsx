import { useT } from '../lib/i18n/react'
import { CreateIdeaWorkbench } from '../components/CreateIdeaWorkbench.tsx'
import { useCreateFloors } from '../lib/studio/createSurfaceBridge.tsx'

export function LightAppIdeaPage() {
  const tr = useT()
  const floors = useCreateFloors()
  const model = floors.idea
  if (!model) {
    return <p className="studio-create-page-empty">{tr('studio.createIm.ideaPage')}</p>
  }
  return (
    <div className="studio-create-idea-floor" data-testid="create-idea-page">
      {model.iterateScope ? (
        model.showIdeaScope ? model.scope : null
      ) : (
        <>
          {!model.ideaScopeOpen ? (
            <div className="studio-create-im-brief" data-testid="create-idea-brief">
              <button
                type="button"
                className="studio-create-im-inspire-btn"
                data-testid="create-inspire-open"
                disabled={model.inspireDisabled}
                onClick={model.onOpenInspire}
              >
                {model.inspireLabel}
              </button>
            </div>
          ) : null}
          <div className="studio-idea-bench-slot" hidden={!model.ideaScopeOpen}>
            {model.bench ? <CreateIdeaWorkbench {...model.bench} /> : null}
          </div>
        </>
      )}
    </div>
  )
}

export function LightAppPlanPage() {
  const tr = useT()
  const floors = useCreateFloors()
  return (
    <div className="studio-create-plan-floor" data-testid="create-plan-page">
      {floors.plan?.body ?? (
        <p className="studio-create-page-empty">{tr('studio.createPlan.empty')}</p>
      )}
    </div>
  )
}

export function LightAppHistoryPage() {
  const tr = useT()
  const floors = useCreateFloors()
  return (
    <div className="studio-create-plan-floor" data-testid="create-history-floor">
      {floors.history?.body ?? (
        <p className="studio-create-page-empty">{tr('studio.history.empty')}</p>
      )}
    </div>
  )
}

export function LightAppPreviewPage() {
  const tr = useT()
  const floors = useCreateFloors()
  if (!floors.previewReady || !floors.preview) {
    return (
      <p className="studio-create-page-empty" data-testid="create-preview-page">
        {tr('studio.createIm.previewEmpty')}
      </p>
    )
  }
  return (
    <div
      className="studio-create-preview-modal-body"
      data-testid="create-preview-page"
    >
      {floors.preview}
    </div>
  )
}

