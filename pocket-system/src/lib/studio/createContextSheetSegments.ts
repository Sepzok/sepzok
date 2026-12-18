import type { CreatePageId } from './createSurfaces.ts'
import { LIGHT_APP_PAGE } from './lightAppPages.ts'

export const CREATE_CONTEXT_SHEET_PEER_PAGES = [
  'idea',
  'process',
  'plan',
] as const satisfies readonly CreatePageId[]

export type CreateContextSheetPeerPage =
  (typeof CREATE_CONTEXT_SHEET_PEER_PAGES)[number]

export function isCreateContextSheetPeerStage(stageId: string | null): boolean {
  return (
    stageId === LIGHT_APP_PAGE.chat ||
    stageId === LIGHT_APP_PAGE.idea ||
    stageId === LIGHT_APP_PAGE.plan ||
    stageId === LIGHT_APP_PAGE.preview ||
    stageId === LIGHT_APP_PAGE.history
  )
}

export function createPageFromLightAppStage(
  stageId: string,
): 'idea' | 'plan' | 'preview' | 'history' | 'process' | null {
  if (stageId === LIGHT_APP_PAGE.chat) return 'process'
  if (stageId === LIGHT_APP_PAGE.idea) return 'idea'
  if (stageId === LIGHT_APP_PAGE.plan) return 'plan'
  if (stageId === LIGHT_APP_PAGE.preview) return 'preview'
  if (stageId === LIGHT_APP_PAGE.history) return 'history'
  return null
}