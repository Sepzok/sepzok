import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
/** Create-app newbie guide — independent of welcome onboarding. */

export type CreateGuidePhase =
  | 'expectations'
  | 'spotlightPlus'
  | 'pickExample'
  | 'awaitSend'
  | 'awaitBuild'
  | 'suggestModify'
  | 'tourHomePanel'
  | 'tourWorkbenchPanel'
  | 'tourLibrary'
  | 'done'

const DONE_KEY = 'sepzok.createGuide.done'
const PHASE_KEY = 'sepzok.createGuide.phase'

const PHASES: readonly CreateGuidePhase[] = [
  'expectations',
  'spotlightPlus',
  'pickExample',
  'awaitSend',
  'awaitBuild',
  'suggestModify',
  'tourHomePanel',
  'tourWorkbenchPanel',
  'tourLibrary',
  'done',
] as const

const PHASE_SET = new Set<string>(PHASES)

export function isCreateGuidePhase(value: unknown): value is CreateGuidePhase {
  return typeof value === 'string' && PHASE_SET.has(value)
}

export function isCreateGuideDone(): boolean {
  return hostStorageGet(DONE_KEY) === '1'
}

export function markCreateGuideDone(): void {
  hostStorageSet(DONE_KEY, '1')
  hostStorageRemove(PHASE_KEY)
}

export function resetCreateGuide(): void {
  hostStorageRemove(DONE_KEY)
  hostStorageSet(PHASE_KEY, 'expectations')
}

/** Active phase while guide is in progress; null when done or never started. */
export function getCreateGuidePhase(): CreateGuidePhase | null {
  if (isCreateGuideDone()) return null
  const raw = hostStorageGet(PHASE_KEY)
  if (isCreateGuidePhase(raw) && raw !== 'done') return raw
  return null
}

export function setCreateGuidePhase(phase: CreateGuidePhase): void {
  if (phase === 'done') {
    markCreateGuideDone()
    return
  }
  hostStorageRemove(DONE_KEY)
  hostStorageSet(PHASE_KEY, phase)
}

/** Start or resume: clears done and sets expectations. */
export function startCreateGuide(): CreateGuidePhase {
  resetCreateGuide()
  return 'expectations'
}

/**
 * Coach marks do not auto-start. Empty home and the center slot lead.
 */
export function shouldAutoStartCreateGuide(_opts: {
  onboardingDone: boolean
  shellHomeView: boolean
}): boolean {
  return false
}

/** Advance to a later phase; no-op if target is not after current. */
export function advanceCreateGuidePhase(
  current: CreateGuidePhase | null,
  next: CreateGuidePhase,
): CreateGuidePhase {
  if (!current || current === 'done') {
    if (next === 'done') {
      markCreateGuideDone()
      return 'done'
    }
    setCreateGuidePhase(next)
    return next
  }
  const curIdx = PHASES.indexOf(current)
  const nextIdx = PHASES.indexOf(next)
  if (nextIdx < 0) return current
  if (nextIdx < curIdx) return current
  setCreateGuidePhase(next)
  return next
}

export function nextCreateGuidePhase(
  current: CreateGuidePhase,
): CreateGuidePhase {
  if (current === 'suggestModify') return 'done'
  const idx = PHASES.indexOf(current)
  if (idx < 0 || idx >= PHASES.length - 1) return 'done'
  return PHASES[idx + 1]!
}

export const CREATE_GUIDE_PHASES = PHASES

/** Phases that use the shell spotlight overlay (not Studio-only). */
export function isShellSpotlightPhase(phase: CreateGuidePhase | null): boolean {
  return (
    phase === 'spotlightPlus' ||
    phase === 'tourHomePanel' ||
    phase === 'tourWorkbenchPanel' ||
    phase === 'tourLibrary'
  )
}

export function guideTargetForPhase(
  phase: CreateGuidePhase | null,
): 'quick-create' | 'home-tab' | 'workbench-tab' | 'library-tab' | 'discover-tab' | null {
  switch (phase) {
    case 'spotlightPlus':
      return 'quick-create'
    case 'tourHomePanel':
      return 'home-tab'
    case 'tourWorkbenchPanel':
      return 'discover-tab'
    case 'tourLibrary':
      return 'library-tab'
    default:
      return null
  }
}
