import type { PocketApp } from '../../types.ts'
import type { StudioHarnessSurface } from '../agent/harnessPacks/types.ts'
import { picksVoxelWorldTopic } from '../createGuide/taxonomyCore.ts'
import { isVoxelWorldApp } from '../voxel/identity.ts'
import { looksLikeVoxelWorldIntent } from './voxelIntent.ts'

export type StudioRunMode = 'skin' | 'scene' | 'app'

export type StudioSurfaceOpts = {
  skinMode?: boolean
  presetId?: string
  entry?: 'studio' | 'play' | 'p3d' | 'draw'
  files?: PocketApp['files']
  requestedCapabilities?: PocketApp['requestedCapabilities']
  packageKey?: PocketApp['packageKey']
  ideaText?: string
  topicIds?: readonly string[] | null
  topicId?: string | null
  allowVoxel?: boolean
}

export type StudioSurfaceReason =
  | 'entry'
  | 'skin'
  | 'scene-preset'
  | 'voxel-app'
  | 'voxel-topic'
  | 'voxel-intent'
  | 'app'

export type StudioSurfaceDecision = {
  surface: StudioHarnessSurface
  reason: StudioSurfaceReason
}

/** Silent surface for the studio.harness facade. Not a user-visible picker. */
export function studioSurfaceDecision(
  opts: StudioSurfaceOpts,
): StudioSurfaceDecision {
  if (opts.entry === 'play') return { surface: 'play', reason: 'entry' }
  if (opts.entry === 'p3d') return { surface: 'p3d', reason: 'entry' }
  if (opts.entry === 'draw') return { surface: 'draw', reason: 'entry' }
  if (opts.skinMode) return { surface: 'skin', reason: 'skin' }
  if (opts.presetId === 'sepzap-scene-studio') {
    return { surface: 'scene', reason: 'scene-preset' }
  }
  if (
    isVoxelWorldApp({
      packageKey: opts.packageKey,
      files: opts.files,
      requestedCapabilities: opts.requestedCapabilities,
    })
  ) {
    return { surface: 'voxel', reason: 'voxel-app' }
  }
  if (
    opts.allowVoxel === true &&
    picksVoxelWorldTopic({
      topicIds: opts.topicIds,
      topicId: opts.topicId,
    })
  ) {
    return { surface: 'voxel', reason: 'voxel-topic' }
  }
  if (looksLikeVoxelWorldIntent(opts.ideaText || '')) {
    return { surface: 'voxel', reason: 'voxel-intent' }
  }
  return { surface: 'app', reason: 'app' }
}

export function studioSurface(opts: StudioSurfaceOpts): StudioHarnessSurface {
  return studioSurfaceDecision(opts).surface
}

/** Host entry/skin/scene stay pinned; app Studio may silently become voxel. */
export function liveStudioSurfaceDecision(opts: {
  hostSurface: StudioHarnessSurface
  files?: StudioSurfaceOpts['files']
  requestedCapabilities?: StudioSurfaceOpts['requestedCapabilities']
  packageKey?: StudioSurfaceOpts['packageKey']
  presetId?: string
  ideaText?: string
  topicIds?: StudioSurfaceOpts['topicIds']
  topicId?: StudioSurfaceOpts['topicId']
  allowVoxel?: boolean
}): StudioSurfaceDecision {
  if (opts.hostSurface === 'play') return { surface: 'play', reason: 'entry' }
  if (opts.hostSurface === 'p3d') return { surface: 'p3d', reason: 'entry' }
  if (opts.hostSurface === 'draw') return { surface: 'draw', reason: 'entry' }
  if (opts.hostSurface === 'skin') return { surface: 'skin', reason: 'skin' }
  if (opts.hostSurface === 'scene') {
    return { surface: 'scene', reason: 'scene-preset' }
  }
  return studioSurfaceDecision({
    files: opts.files,
    requestedCapabilities: opts.requestedCapabilities,
    packageKey: opts.packageKey,
    presetId: opts.presetId,
    ideaText: opts.ideaText,
    topicIds: opts.topicIds,
    topicId: opts.topicId,
    allowVoxel: opts.allowVoxel,
  })
}

export function studioIdeaTextFromApp(
  app: Pick<PocketApp, 'messages' | 'description'>,
  extra?: string,
): string {
  const users = (app.messages || [])
    .filter((message) => message.role === 'user' && (!message.kind || message.kind === 'chat'))
    .slice(-3)
    .map((message) => message.content)
  return [extra, ...users, app.description]
    .filter((part): part is string => typeof part === 'string' && Boolean(part.trim()))
    .join('\n')
}

/** Resolve Agent studioMode from the latest host skin flag + app preset. */
export function studioRunMode(opts: {
  skinMode: boolean
  presetId?: string
}): StudioRunMode {
  const surface = studioSurface(opts)
  if (surface === 'skin' || surface === 'scene' || surface === 'app') {
    return surface
  }
  return 'app'
}

export function previewHostForSurface(surface: StudioHarnessSurface): string {
  if (surface === 'voxel') return 'voxel'
  if (surface === 'skin') return 'run-host-bridge'
  if (surface === 'scene') return 'scene'
  if (surface === 'play' || surface === 'p3d' || surface === 'draw') {
    return 'module'
  }
  return 'run'
}
