import { useEffect } from 'react'
import {
  subscribeRepairTranscript,
  hasRepairDetail,
} from '../../../lib/diagnostics/repairTranscript.ts'
import {
  hasUsableCreatePlan,
  applyCreatePlanOnApp,
} from '../../../lib/studio/createPlan.ts'

export function useStudioPersistWatchers(studioBag: Record<string, any>) {
  const {
    app,
    appRef,
    appendTranscript,
    composerError,
    createDraftRef,
    error,
    errorDetail,
    ideaActionCatalog,
    onAppChange,
    persist,
    persistCreateHint,
    persistDraftActionFlags,
  } = studioBag
  useEffect(() => {
    return subscribeRepairTranscript(({ appId, messages }) => {
      if (appId !== appRef.current.id) return
      for (const msg of messages) {
        if (msg.detail && hasRepairDetail(appRef.current.messages, msg.detail)) {
          continue
        }
        void appendTranscript(msg)
      }
    })
  }, [appendTranscript])


  useEffect(() => {
    persistDraftActionFlags(createDraftRef.current, 'fill')
  }, [app.createPlan, ideaActionCatalog])

  useEffect(() => {
    const current = appRef.current
    if (!hasUsableCreatePlan(current.createPlan)) return
    const next = applyCreatePlanOnApp(current, current.createPlan)
    if (next === current) return
    appRef.current = next
    onAppChange(next)
    void persist(next)
  }, [app.id, app.createPlan?.revision, onAppChange, persist])


  useEffect(() => {
    if (error.trim()) persistCreateHint(error, errorDetail || undefined)
  }, [error, errorDetail, persistCreateHint])

  useEffect(() => {
    if (composerError.trim()) persistCreateHint(composerError)
  }, [composerError, persistCreateHint])
  return {}
}
