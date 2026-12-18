import type { StudioHarnessPack, StudioHarnessSurface } from '../agent/harnessPacks/types.ts'
import { previewHostForSurface, type StudioSurfaceReason } from './runMode.ts'

export type StudioHarnessTrailEntry = {
  at: number
  surface: StudioHarnessSurface
  harnessId: string
  reason: StudioSurfaceReason | string
}

export type StudioHarnessRunSnapshot = {
  surface: StudioHarnessSurface
  reason: StudioSurfaceReason | string
  harnessId: string
  workspace: string
  domain: string
  studioMode: string
  requirePreview: boolean
  requireTests: string
  previewHost: string
  previewHostUsed?: string
  tools: string[]
  pinned: boolean
  resolveOk: boolean
  resolveReason?: string
  trail: StudioHarnessTrailEntry[]
}

export function buildHarnessRunSnapshot(input: {
  pack?: StudioHarnessPack | null
  surface: StudioHarnessSurface
  reason: StudioSurfaceReason | string
  studioMode?: string
  pinned: boolean
  previewHostUsed?: string
  resolveOk?: boolean
  resolveReason?: string
  prev?: StudioHarnessRunSnapshot | null
  now?: number
}): StudioHarnessRunSnapshot {
  const at = input.now ?? Date.now()
  const pack = input.pack
  const resolveOk = input.resolveOk !== false && Boolean(pack)
  const snapshot: StudioHarnessRunSnapshot = {
    surface: input.surface,
    reason: input.reason,
    harnessId: pack?.id || input.prev?.harnessId || '',
    workspace: pack?.workspace || input.surface,
    domain: pack?.domain || input.surface,
    studioMode:
      input.studioMode ||
      (input.surface === 'skin' || input.surface === 'scene'
        ? input.surface
        : 'app'),
    requirePreview: Boolean(pack?.loop.requirePreview),
    requireTests: pack?.loop.requireTests || 'never',
    previewHost: previewHostForSurface(input.surface),
    ...(input.previewHostUsed ? { previewHostUsed: input.previewHostUsed } : {}),
    tools: pack ? [...pack.tools] : [],
    pinned: input.pinned,
    resolveOk,
    ...(input.resolveReason ? { resolveReason: input.resolveReason } : {}),
    trail: [],
  }
  const prevTrail = input.prev?.trail || []
  const changed =
    !input.prev ||
    input.prev.surface !== snapshot.surface ||
    input.prev.harnessId !== snapshot.harnessId
  snapshot.trail = changed
    ? [
        ...prevTrail.slice(-11),
        {
          at,
          surface: snapshot.surface,
          harnessId: snapshot.harnessId,
          reason: snapshot.reason,
        },
      ].slice(-12)
    : prevTrail
  if (input.prev?.previewHostUsed && !snapshot.previewHostUsed) {
    snapshot.previewHostUsed = input.prev.previewHostUsed
  }
  return snapshot
}

export function formatHarnessRunSnapshot(snapshot: StudioHarnessRunSnapshot): string {
  const trail = snapshot.trail
    .map((row) => `${row.surface}@${row.harnessId} (${row.reason})`)
    .join(' → ')
  return [
    `surface=${snapshot.surface}`,
    `reason=${snapshot.reason}`,
    `harnessId=${snapshot.harnessId}`,
    `workspace=${snapshot.workspace}`,
    `domain=${snapshot.domain}`,
    `studioMode=${snapshot.studioMode}`,
    `requirePreview=${snapshot.requirePreview}`,
    `requireTests=${snapshot.requireTests}`,
    `previewHost=${snapshot.previewHost}`,
    snapshot.previewHostUsed
      ? `previewHostUsed=${snapshot.previewHostUsed}`
      : '',
    `pinned=${snapshot.pinned}`,
    `resolveOk=${snapshot.resolveOk}`,
    snapshot.resolveReason ? `resolveReason=${snapshot.resolveReason}` : '',
    `tools=${snapshot.tools.join(',')}`,
    trail ? `trail=${trail}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}
