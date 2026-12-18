import { createPageForOpen } from '../../../lib/studio/createSurfaces.ts'
import { hydrateCreateDraft } from '../../../lib/studio/createBrief.ts'
import {
  recallTypedCreateBrief,
  retargetTypedCreateBrief,
  shouldKeepTypedCreateBrief,
} from '../../../lib/studio/createImTurns.ts'
import {
  resetCreatePreviewModeOnAppChange,
} from '../../../lib/studio/createPreviewStack.ts'
import { resetCreateLookOnAppChange } from '../../../lib/studio/createLook.ts'

/** 换应用 id 时在渲染阶段同步草稿与创作页状态（须在 createPageState 之后调用）。 */
export function syncCreateDraftOnAppIdChange(studioBag: Record<string, any>) {
  const {
    app,
    autoSubmit,
    createDraftAppIdRef,
    createDraftRef,
    ideaLuckyResetAtRef,
    lastCodePersistRef,
    lastPersistedDraftRef,
    lastPersistedFilesRef,
    occupancyRef,
    prevUsableCreatePlanRef,
    sawBusyForPreviewRef,
    setAutoMakeBanner,
    setKeepForegroundBanner,
    setAutoMakePrefOpen,
    setCreatePage,
    setCreatePlanQuote,
    setIdeaLuckyResetAt,
    setPreviewUsableLatch,
    typedBriefRef,
  } = studioBag

  if (createDraftAppIdRef.current !== app.id) {
    const previousAppId = createDraftAppIdRef.current
    createDraftAppIdRef.current = app.id
    createDraftRef.current = hydrateCreateDraft(app.createDraft)
    lastPersistedDraftRef.current =
      app.createPending === true || app.createDraft
        ? hydrateCreateDraft(app.createDraft)
        : null
    lastPersistedFilesRef.current = app.files || {}
    lastCodePersistRef.current = {
      files: app.files || {},
      createPlan: app.createPlan,
      appSpec: app.appSpec,
    }
    resetCreateLookOnAppChange()
    resetCreatePreviewModeOnAppChange()
    setCreatePage(
      createPageForOpen(app, { autoSubmit: autoSubmit === true }),
    )
    setCreatePlanQuote(null)
    setPreviewUsableLatch(false)
    occupancyRef.current = 'process'
    sawBusyForPreviewRef.current = false
    setAutoMakeBanner(false)
    setKeepForegroundBanner(false)
    setAutoMakePrefOpen(false)
    prevUsableCreatePlanRef.current = null
    ideaLuckyResetAtRef.current = 0
    setIdeaLuckyResetAt(0)
    const carried =
      typedBriefRef.current.trim() ||
      recallTypedCreateBrief(previousAppId, { allowRecent: true })
    if (carried && shouldKeepTypedCreateBrief(app.messages || [], carried)) {
      retargetTypedCreateBrief(previousAppId, app.id)
      typedBriefRef.current = carried
      if (!(createDraftRef.current.ideaNotes ?? '').trim()) {
        createDraftRef.current = {
          ...createDraftRef.current,
          ideaNotes: carried,
        }
      }
    } else {
      typedBriefRef.current = ''
    }
  }
}