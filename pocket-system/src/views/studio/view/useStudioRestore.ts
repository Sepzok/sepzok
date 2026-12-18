import {
  useState,
  useCallback,
} from 'react'
import { shouldOfferRestoreLookup } from '../../../lib/appRestorePoint'
import {
  type AppVersionMeta,
  type AppVersionRecord,
  listAppVersionMetas,
  readAppVersionRecord,
  restoreAppVersionById,
} from '../../../lib/appVersionHost.ts'
import { recordAndSoftParts } from '../../../lib/diagnostics/userFacingError'
import type { CreatePlan } from '../../../lib/studio/createPlan.ts'
import { restorePlanFromArchive } from '../../../lib/studio/planArchive.ts'

export function useStudioRestoreState(studioBag: Record<string, any>) {
  void studioBag
  const [restoreBusy, setRestoreBusy] = useState(false)
  const [restoreNote, setRestoreNote] = useState('')
  return {
    restoreBusy,
    setRestoreBusy,
    restoreNote,
    setRestoreNote,
  }
}

export function useStudioRestoreActions(studioBag: Record<string, any>) {
  const {
    app,
    appRef,
    lastCodePersistRef,
    lastPersistedFilesRef,
    onAppChange,
    persistCreatePlan,
    refreshPreview,
    restoreBusy,
    setError,
    setRestoreBusy,
    setRestoreNote,
    tr,
  } = studioBag
  /** Past versions of the app, newest first. Read when the history face opens. */
  const listRestoreVersions = useCallback(
    (): Promise<AppVersionMeta[]> => listAppVersionMetas(app.id),
    [app.id],
  )

  const readRestoreVersionRecord = useCallback(
    (versionId: string): Promise<AppVersionRecord | null> =>
      readAppVersionRecord(app.id, versionId),
    [app.id],
  )

  const restorePlanEdition = useCallback(
    (targetPlan: CreatePlan) => {
      if (typeof persistCreatePlan !== 'function') return
      const next = restorePlanFromArchive(appRef?.current?.createPlan ?? app.createPlan, targetPlan)
      persistCreatePlan(next)
      setRestoreNote(tr('studio.history.plan.restored'))
    },
    [app.createPlan, appRef, persistCreatePlan, setRestoreNote, tr],
  )

  const restoreAppVersion = useCallback(
    async (versionId: string) => {
      if (!shouldOfferRestoreLookup(app) || restoreBusy) return
      setError('')
      setRestoreNote('')
      setRestoreBusy(true)
      try {
        const next = await restoreAppVersionById(app, versionId)
        lastPersistedFilesRef.current = next.files || {}
        lastCodePersistRef.current = {
          files: next.files || {},
          createPlan: next.createPlan,
          appSpec: next.appSpec,
        }
        onAppChange(next)
        refreshPreview()
        setRestoreNote(tr('library.official.toast.restoredOlder'))
      } catch (err) {
        const parts = recordAndSoftParts(err, {
          kind: 'host',
          tags: ['studio', 'restore'],
          appId: app.id,
          appName: app.name,
        })
        setError(parts.message, parts.detail)
        setRestoreNote(parts.message)
      } finally {
        setRestoreBusy(false)
      }
    },
    [app, onAppChange, refreshPreview, restoreBusy, tr],
  )
  return {
    listRestoreVersions,
    readRestoreVersionRecord,
    restoreAppVersion,
    restorePlanEdition,
  }
}
