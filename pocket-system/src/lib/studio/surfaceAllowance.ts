/**
 * Opaque surface allow flags for Studio views.
 * Views pass this object through; they must not name capability packages.
 */
import { pluginRouteEnabled } from '../capability/pluginRoutes.assembled.ts'
import { subscribeHostModulePreview } from '../distribution/hostModulePreview.ts'
import { ideaTopicIdsFromDraft } from './createImTurns.ts'
import { voxelEmptyIslandFinishGateMessage } from './emptyStarter.ts'
import {
  studioIdeaTextFromApp,
  studioSurfaceDecision,
  type StudioSurfaceDecision,
} from './runMode.ts'
import type { CreateDraftSnapshot } from './createBrief.ts'
import type { PocketApp } from '../../types.ts'

export type StudioSurfaceAllow = {
  allowVoxel: boolean
}

export function getStudioSurfaceAllow(): StudioSurfaceAllow {
  return { allowVoxel: pluginRouteEnabled('voxel') }
}

export function subscribeStudioSurfaceAllow(fn: () => void): () => void {
  return subscribeHostModulePreview(fn)
}

export function surfaceAllowEnabled(
  allow: StudioSurfaceAllow | undefined | null,
): boolean {
  return allow?.allowVoxel === true
}

/** Spread into options that expect `allowVoxel?: true`. */
export function spreadSurfaceAllowOpt(
  allow: StudioSurfaceAllow | undefined | null,
): { allowVoxel?: true } {
  return surfaceAllowEnabled(allow) ? { allowVoxel: true } : {}
}

export type StudioSurfaceDescription = {
  surface: StudioSurfaceDecision['surface']
  reason: StudioSurfaceDecision['reason']
  hidesCreateGuide: boolean
  finishBlocked: boolean
}

export function describeStudioSurface(
  app: Pick<
    PocketApp,
    | 'files'
    | 'requestedCapabilities'
    | 'packageKey'
    | 'messages'
    | 'description'
  >,
  draft?: CreateDraftSnapshot | null,
  allow: StudioSurfaceAllow = getStudioSurfaceAllow(),
): StudioSurfaceDescription {
  const decision = studioSurfaceDecision({
    files: app.files,
    requestedCapabilities: app.requestedCapabilities,
    packageKey: app.packageKey,
    ideaText: studioIdeaTextFromApp(app),
    topicIds: ideaTopicIdsFromDraft(draft ?? {}),
    topicId: draft?.topicId ?? null,
    allowVoxel: allow.allowVoxel,
  })
  const finishBlocked =
    decision.surface === 'voxel' &&
    Boolean(
      voxelEmptyIslandFinishGateMessage(
        app.files,
        'official.voxel',
        app.requestedCapabilities,
      ),
    )
  return {
    surface: decision.surface,
    reason: decision.reason,
    hidesCreateGuide: decision.surface === 'voxel',
    finishBlocked,
  }
}
