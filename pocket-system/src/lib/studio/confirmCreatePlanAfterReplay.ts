import type { AppFileMap, AppIcon, PreferredOrientation } from '../../types'
import { createMakePhase, hasUsableCreatePlan, isCreateExecuting, type CreatePlan } from './createPlan.ts'
import { hydrateCreatePlanFromFiles, stampPlanFilesOnApp } from './planSync.ts'
import { isEmptyStarterApp } from './emptyStarter.ts'
import { applyHostMakeOnApp } from './studioEvents/index.ts'

/** Stamp host-make on an empty-starter app once replay has a usable plan (no chat bubble). */
export function confirmCreatePlanAfterReplay<
  T extends {
    files: AppFileMap
    createPlan?: CreatePlan | null
    name: string
    description?: string
    icon?: AppIcon | null
    preferredOrientation?: PreferredOrientation
  },
>(app: T): T {
  const plan =
    hydrateCreatePlanFromFiles(app.files, app.createPlan) || app.createPlan
  if (!hasUsableCreatePlan(plan)) return app
  if (!isEmptyStarterApp(app.files)) return app
  if (isCreateExecuting(app.createPlan)) return app
  if (createMakePhase({ files: app.files, plan }) !== 'ready') return app
  return stampPlanFilesOnApp(
    applyHostMakeOnApp({ ...app, createPlan: plan }),
  ) as T
}
