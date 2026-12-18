import {
  resolveStudioHarness,
  studioModeFromPack,
  type StudioHarnessSurface,
} from '../agent/harnessPacks/index.ts'
import type { PocketApp } from '../../types.ts'
import {
  buildHarnessRunSnapshot,
  type StudioHarnessRunSnapshot,
} from './harnessRun.ts'
import {
  liveStudioSurfaceDecision,
  studioIdeaTextFromApp,
  type StudioSurfaceDecision,
} from './runMode.ts'

export function ideaTextFromStudioInputs(input: {
  extra?: string
  draft?: string
  prefHints?: string
  actionHints?: string
  ideaNotes?: string
  topicTitle?: string
  topicCustom?: string
  categoryCustom?: string
  topicLabel?: string
  categoryLabel?: string
  answers?: Array<string | undefined>
  app: Pick<PocketApp, 'messages' | 'description'>
}): string {
  return [
    input.extra,
    input.draft,
    input.prefHints,
    input.actionHints,
    input.ideaNotes,
    input.topicTitle,
    input.topicCustom,
    input.categoryCustom,
    input.topicLabel,
    input.categoryLabel,
    ...(input.answers || []),
    studioIdeaTextFromApp(input.app),
  ]
    .filter((part): part is string => typeof part === 'string' && Boolean(part.trim()))
    .join('\n')
}

export function resolveLiveStudioHarness(input: {
  hostSurface: StudioHarnessSurface
  app: PocketApp
  ideaText?: string
  topicIds?: readonly string[] | null
  topicId?: string | null
  allowVoxel?: boolean
  onDeviceModelId?: string
  onDevice4b?: boolean
  previewHostUsed?: string
  prev?: StudioHarnessRunSnapshot | null
}): {
  decision: StudioSurfaceDecision
  packId?: string
  snapshot: StudioHarnessRunSnapshot
} {
  const decision = liveStudioSurfaceDecision({
    hostSurface: input.hostSurface,
    files: input.app.files,
    requestedCapabilities: input.app.requestedCapabilities,
    packageKey: input.app.packageKey,
    presetId: input.app.presetId,
    ideaText: input.ideaText,
    topicIds: input.topicIds,
    topicId: input.topicId,
    allowVoxel: input.allowVoxel,
  })
  const resolved = resolveStudioHarness({
    surface: decision.surface,
    studioHarnessId: input.app.studioHarnessId,
    onDeviceModelId: input.onDeviceModelId,
    onDevice4b: input.onDevice4b,
  })
  const pinned = Boolean(input.app.studioHarnessId?.trim())
  const prev = input.prev ?? input.app.sessionDiagnostics?.harness
  if (resolved.ok === false) {
    return {
      decision,
      snapshot: buildHarnessRunSnapshot({
        surface: decision.surface,
        reason: decision.reason,
        pinned,
        previewHostUsed: input.previewHostUsed,
        resolveOk: false,
        resolveReason: resolved.reason,
        prev,
      }),
    }
  }
  return {
    decision,
    packId: resolved.pack.id,
    snapshot: buildHarnessRunSnapshot({
      pack: resolved.pack,
      surface: decision.surface,
      reason: decision.reason,
      studioMode: studioModeFromPack(resolved.pack),
      pinned,
      previewHostUsed: input.previewHostUsed,
      resolveOk: true,
      prev,
    }),
  }
}
