import {
  filesForPageDisplay,
  isPageContentApp,
} from '../pageRender/index.ts'
import type { PocketApp } from '../../types.ts'

/** Retired Page Studio preset. Existing apps become ordinary light apps. */
export const RETIRED_PAGE_STUDIO_PRESET_ID = 'pocket-page-studio'

/** Retired official page harness. Canonicalize to official.app. */
export const RETIRED_PAGE_HARNESS_ID = 'official.page'

export function isRetiredPageStudioApp(app: {
  presetId?: string
  studioHarnessId?: string
} | null | undefined): boolean {
  if (!app) return false
  return (
    app.presetId === RETIRED_PAGE_STUDIO_PRESET_ID ||
    app.studioHarnessId === RETIRED_PAGE_HARNESS_ID
  )
}

function sameFiles(
  a: Record<string, string> | undefined,
  b: Record<string, string> | undefined,
): boolean {
  if (a === b) return true
  if (!a || !b) return false
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  for (const key of keys) {
    if (a[key] !== b[key]) return false
  }
  return true
}

/** Materialize leftover page data into index.html and drop page-studio markers. */
export function retirePageStudioApp<T extends {
  presetId?: string
  studioHarnessId?: string
  files?: PocketApp['files']
}>(app: T): T {
  const dropPreset = app.presetId === RETIRED_PAGE_STUDIO_PRESET_ID
  const dropHarness = app.studioHarnessId === RETIRED_PAGE_HARNESS_ID
  const files = app.files
  const nextFiles =
    files && isPageContentApp(files) ? filesForPageDisplay({ ...files }) : files
  const filesChanged = !sameFiles(files, nextFiles)
  if (!dropPreset && !dropHarness && !filesChanged) return app
  const next = { ...app }
  if (dropPreset) delete next.presetId
  if (dropHarness) delete next.studioHarnessId
  if (filesChanged) next.files = nextFiles
  return next
}
