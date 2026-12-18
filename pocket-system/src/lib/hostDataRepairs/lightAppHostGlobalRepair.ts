import { getApp, listApps, putApp } from '../db.ts'
import {
  lightAppFilesNeedHostGlobalRewrite,
  rewriteLightAppHostGlobals,
} from './rewriteLightAppHostGlobals.ts'
import type { HostDataRepair } from './registry.ts'

export const LIGHT_APP_HOST_GLOBAL_REPAIR_ID = 'light-app-host-global-sepzok'

export const lightAppHostGlobalRepair: HostDataRepair = {
  id: LIGHT_APP_HOST_GLOBAL_REPAIR_ID,
  async collectTargets() {
    const listed = await listApps()
    const targets: { id: string; name: string }[] = []
    for (const row of listed) {
      const app = await getApp(row.id)
      if (!app?.files) continue
      if (!lightAppFilesNeedHostGlobalRewrite(app.files)) continue
      targets.push({
        id: app.id,
        name: typeof app.name === 'string' && app.name.trim() ? app.name.trim() : app.id,
      })
    }
    return targets
  },
  async apply(targets, onProgress) {
    const total = targets.length
    for (let i = 0; i < targets.length; i += 1) {
      const target = targets[i]!
      onProgress({
        appName: target.name,
        current: i + 1,
        total,
      })
      const app = await getApp(target.id)
      if (!app?.files) continue
      if (!lightAppFilesNeedHostGlobalRewrite(app.files)) continue
      const files = rewriteLightAppHostGlobals(app.files)
      await putApp({
        ...app,
        files,
        updatedAt: Date.now(),
      })
    }
  },
}
