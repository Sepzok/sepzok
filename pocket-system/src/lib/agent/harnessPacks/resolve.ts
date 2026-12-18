import { getLocale } from '../../i18n/runtime.ts'
import { isStudioOnDeviceModel } from '../../llm/ondevice/catalog.ts'
import { defaultAppFlowForOnDeviceModel } from './appFlow.ts'
import { getOfficialHarnessPack, listOfficialHarnessPacks, localizeOfficialHarnessPack } from './official.ts'
import {
  isCommunityPackEnabled,
  loadStudioHarnessPrefs,
  resolvedSurfaceHarnessId,
  type StudioHarnessPrefs,
} from './prefs.ts'
import {
  canonicalizeOfficialHarnessId,
  COMMUNITY_WORKSPACES,
  DEFAULT_SURFACE_HARNESS,
  isOfficialHarnessId,
  isSlimOnDevicePack,
  LEGACY_STANDALONE_HARNESS_ID,
  LEGACY_SUITE_HARNESS_ID,
  OFFICIAL_HARNESS_IDS,
  type StudioHarnessPack,
  type StudioHarnessSurface,
} from './types.ts'

function isLegacyMinicpmHarnessId(id: string): boolean {
  return id === LEGACY_STANDALONE_HARNESS_ID || id === LEGACY_SUITE_HARNESS_ID
}

export type ResolveStudioHarnessReason =
  | 'missing_pinned'
  | 'too_heavy'
  | 'disabled'

export class StudioHarnessResolveError extends Error {
  readonly reason: ResolveStudioHarnessReason

  constructor(message: string, reason: ResolveStudioHarnessReason) {
    super(message)
    this.name = 'StudioHarnessResolveError'
    this.reason = reason
  }
}

export type ResolveStudioHarnessResult =
  | { ok: true; pack: StudioHarnessPack }
  | { ok: false; reason: ResolveStudioHarnessReason }

export interface ResolveStudioHarnessInput {
  surface: StudioHarnessSurface
  studioHarnessId?: string
  onDevice4b?: boolean
  onDeviceModelId?: string
  prefs?: StudioHarnessPrefs
  extraPacks?: StudioHarnessPack[]
}

function workspaceFitsSurface(
  pack: StudioHarnessPack,
  surface: StudioHarnessSurface,
): boolean {
  if (surface === 'play') return pack.workspace === 'play'
  if (surface === 'p3d') return pack.workspace === 'p3d'
  if (surface === 'draw') return pack.workspace === 'draw'
  if (surface === 'voxel') return pack.workspace === 'voxel'
  if (surface === 'coding') return pack.workspace === 'project'
  if (surface === 'skin') return pack.workspace === 'skin'
  if (surface === 'scene') return pack.workspace === 'scene'
  return pack.workspace === 'light-app'
}

export function listKnownHarnessPacks(
  prefs: StudioHarnessPrefs = loadStudioHarnessPrefs(),
  extraPacks: StudioHarnessPack[] = [],
): StudioHarnessPack[] {
  const byId = new Map<string, StudioHarnessPack>()
  for (const pack of listOfficialHarnessPacks()) {
    byId.set(pack.id, localizeOfficialHarnessPack(pack, getLocale()))
  }
  for (const pack of prefs.communityPacks) byId.set(pack.id, pack)
  for (const pack of extraPacks) byId.set(pack.id, pack)
  return [...byId.values()]
}

export function findHarnessPack(
  id: string,
  prefs: StudioHarnessPrefs = loadStudioHarnessPrefs(),
  extraPacks: StudioHarnessPack[] = [],
): StudioHarnessPack | undefined {
  return (
    localizeFound(
      getOfficialHarnessPack(id),
    ) ||
    extraPacks.find((p) => p.id === id) ||
    prefs.communityPacks.find((p) => p.id === id)
  )
}

function localizeFound(
  pack: StudioHarnessPack | undefined,
): StudioHarnessPack | undefined {
  if (!pack?.official) return pack
  return localizeOfficialHarnessPack(pack, getLocale())
}

function shippingSurface(
  surface: StudioHarnessSurface,
): StudioHarnessSurface {
  return surface
}

/** Deleted official packs. Voxel stays resolvable. */
function isRetiredOfficialPin(id: string): boolean {
  const canonical = canonicalizeOfficialHarnessId(id)
  return (
    canonical === OFFICIAL_HARNESS_IDS.standalone ||
    canonical === OFFICIAL_HARNESS_IDS.suite ||
    canonical === OFFICIAL_HARNESS_IDS.skin ||
    canonical === OFFICIAL_HARNESS_IDS.scene ||
    canonical === OFFICIAL_HARNESS_IDS.play ||
    canonical === OFFICIAL_HARNESS_IDS.p3d ||
    canonical === OFFICIAL_HARNESS_IDS.draw
  )
}

export function resolveStudioHarness(
  input: ResolveStudioHarnessInput,
): ResolveStudioHarnessResult {
  const prefs = input.prefs ?? loadStudioHarnessPrefs()
  const extra = input.extraPacks ?? []
  const surface = shippingSurface(input.surface)

  const pick = (
    id: string,
    pinned: boolean,
  ): ResolveStudioHarnessResult => {
    const pack = findHarnessPack(id, prefs, extra)
    if (!pack) {
      return { ok: false, reason: pinned ? 'missing_pinned' : 'disabled' }
    }
    if (!isCommunityPackEnabled(pack.id, prefs)) {
      return { ok: false, reason: pinned ? 'missing_pinned' : 'disabled' }
    }
    if (!workspaceFitsSurface(pack, surface)) {
      return { ok: false, reason: pinned ? 'missing_pinned' : 'disabled' }
    }
    if (
      input.onDevice4b &&
      !isSlimOnDevicePack(pack) &&
      !(pack.official && pack.id === DEFAULT_SURFACE_HARNESS[surface])
    ) {
      return { ok: false, reason: 'too_heavy' }
    }
    if (
      (surface === 'play' ||
        surface === 'p3d' ||
        surface === 'draw' ||
        surface === 'voxel') &&
      !isOfficialHarnessId(pack.id)
    ) {
      return { ok: false, reason: pinned ? 'missing_pinned' : 'disabled' }
    }
    if (
      !pack.official &&
      !COMMUNITY_WORKSPACES.has(pack.workspace)
    ) {
      return { ok: false, reason: 'disabled' }
    }
    return { ok: true, pack }
  }

  const pinned = input.studioHarnessId?.trim()
  if (pinned && isRetiredOfficialPin(pinned)) {
    return { ok: false, reason: 'missing_pinned' }
  }
  if (pinned && !isRetiredOfficialPin(pinned)) {
    const networkWriter =
      Boolean(input.onDeviceModelId) &&
      !isStudioOnDeviceModel(input.onDeviceModelId || '')
    if (!(isLegacyMinicpmHarnessId(pinned) && networkWriter)) {
      const pinnedPack = findHarnessPack(pinned, prefs, extra)
      if (pinnedPack && workspaceFitsSurface(pinnedPack, surface)) {
        return pick(pinned, true)
      }
      if (!pinnedPack) return pick(pinned, true)
    }
  }

  if (surface === 'app') {
    const byModel = defaultAppFlowForOnDeviceModel(input.onDeviceModelId)
    if (byModel) return pick(byModel, false)
  }

  const mapped = resolvedSurfaceHarnessId(surface, prefs)
  if (!isRetiredOfficialPin(mapped)) {
    const mappedResult = pick(mapped, false)
    if (mappedResult.ok === true) return mappedResult
    if (mappedResult.ok === false && mappedResult.reason === 'too_heavy') {
      return mappedResult
    }
  }

  return pick(DEFAULT_SURFACE_HARNESS[surface], false)
}

export function assertSurfaceMapAllowed(
  surface: StudioHarnessSurface,
  pack: StudioHarnessPack,
): boolean {
  if (surface === 'play' || surface === 'p3d' || surface === 'draw' || surface === 'voxel') {
    return pack.official === true && pack.workspace === surface
  }
  return workspaceFitsSurface(pack, surface)
}
