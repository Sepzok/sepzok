import { withStoredName } from './appNames.ts'
import type { PocketApp } from '../types'
import { hasCreateConversationProgress } from './studio/createImMessages.ts'
import { applyCreatePromptOnCommit } from './studio/createPrompt.ts'

export type StudioBackTarget = 'home' | 'run' | 'back'

export type StudioBackLabelKind = 'home' | 'back' | 'use'

/**
 * Where Studio Back should go. Create conversations peel History to the
 * previous page (home or the chats list). Do not open RunView — that is
 * using the app, not returning. Home skins still go home.
 */
export function resolveStudioBackTarget(opts: {
  isPendingCreate: boolean
  isHomeApp: boolean
}): StudioBackTarget {
  if (opts.isHomeApp) return 'home'
  void opts.isPendingCreate
  return 'back'
}

/**
 * Caption for the Studio back control. Create conversation leave follows
 * History, so the control stays「返回」even after the first Agent send.
 */
export function resolveStudioBackLabelKind(opts: {
  isPendingCreate: boolean
  isHomeApp: boolean
  openedFromRun: boolean
}): StudioBackLabelKind {
  if (opts.isHomeApp) return 'home'
  void opts.isPendingCreate
  void opts.openedFromRun
  return 'back'
}

export function studioBackLabelI18nKey(
  kind: StudioBackLabelKind,
): 'studio.nav.home' | 'studio.nav.back' | 'studio.nav.use' {
  if (kind === 'home') return 'studio.nav.home'
  if (kind === 'use') return 'studio.nav.use'
  return 'studio.nav.back'
}

/**
 * Leave-Studio discard: drop empty unstarted creates. Keep a discussion
 * that already reached disk (`keep`) or is mid first-send commit.
 */
export function shouldDiscardPendingCreate(opts: {
  pendingId: string | null
  committingId: string | null
  keep?: boolean
}): boolean {
  if (opts.keep) return false
  return Boolean(opts.pendingId && opts.pendingId !== opts.committingId)
}

export function isCreatePendingApp(
  app: Pick<PocketApp, 'createPending'>,
): boolean {
  return app.createPending === true
}

/** Back / create-sheet: in-memory pending or a disk create discussion. */
export function isStudioCreateInProgress(opts: {
  pendingCreate: boolean
  createPending?: boolean
}): boolean {
  return opts.pendingCreate || opts.createPending === true
}

/** Ephemeral create: skip putApp until the user has actually participated. */
export function shouldPersistEphemeralCreate(
  messages: readonly Pick<PocketApp['messages'][number], 'role' | 'kind'>[],
): boolean {
  return hasCreateConversationProgress(messages)
}

export function shouldKeepCreateDiscussion(app: {
  createPending?: boolean
  messages: readonly Pick<PocketApp['messages'][number], 'role' | 'kind'>[]
}): boolean {
  return (
    app.createPending === true ||
    hasCreateConversationProgress(app.messages)
  )
}

/** Leave: keep discussed creates; back peels History (not RunView). */
export function planPendingCreateLeave(opts: {
  pending: boolean
  app: {
    id: string
    createPending?: boolean
    messages: readonly Pick<PocketApp['messages'][number], 'role' | 'kind'>[]
  }
  committingId: string | null
}): { discard: boolean; isPendingCreate: boolean } {
  const keep = shouldKeepCreateDiscussion(opts.app)
  return {
    discard: shouldDiscardPendingCreate({
      pendingId: opts.pending ? opts.app.id : null,
      committingId: opts.committingId,
      keep,
    }),
    isPendingCreate: opts.pending || opts.app.createPending === true,
  }
}

export function stampCreateDiscussionPersist(
  app: PocketApp,
  draft: NonNullable<PocketApp['createDraft']>,
): PocketApp {
  return {
    ...app,
    createPending: true,
    createDraft: draft,
  }
}

export function clearCreatePendingOnCommit<T extends PocketApp>(app: T): T {
  if (!app.createPending && app.createDraft == null) return app
  return { ...app, createPending: undefined, createDraft: undefined }
}

/** Whether Studio should still treat the session as ephemeral (skip putApp). */
export function isStillEphemeralPending(opts: {
  pendingProp: boolean
  committed: boolean
}): boolean {
  return opts.pendingProp && !opts.committed
}

/**
 * Disk miss after opening Studio / run. Keep an in-memory unnamed draft
 * (pending create or parked session). Leave only when nothing in memory
 * matches — do not bounce a live Studio document to Home.
 */
export function resolveStudioStoreMiss(opts: {
  view: string
  activeId: string
  pendingCreateId: string | null
  memoryApp: PocketApp | null | undefined
}): 'keep' | 'leave' {
  if (opts.pendingCreateId === opts.activeId) return 'keep'
  if (opts.view === 'studio' && opts.memoryApp?.id === opts.activeId) {
    return 'keep'
  }
  return 'leave'
}

/** Prefer a session / pending draft that already has file bodies. */
export function pickStudioOpenApp(
  listed: PocketApp,
  memory: PocketApp | null | undefined,
): PocketApp {
  if (
    memory &&
    memory.id === listed.id &&
    Object.keys(memory.files || {}).length > 0
  ) {
    return memory
  }
  return listed
}

/**
 * True when file bodies are already in memory — openStudio can skip waiting
 * on disk. When false, openStudio still navigates first, then hydrates in the
 * background (catalog-scale chats→studio must not await getApp).
 */
export function canOpenStudioWithoutHydrate(
  app: Pick<PocketApp, 'files'>,
): boolean {
  return Object.keys(app.files || {}).length > 0
}

/**
 * First user send commits a pending create. Subsequent persists are normal putApp.
 */
export async function ensureAppCommitted(
  app: PocketApp,
  opts: {
    pending: boolean
    /** May return the stored app: its name can differ from the input. */
    putApp: (app: PocketApp) => Promise<{ name: string } | void>
    onCommitStart?: (app: PocketApp) => void
  },
): Promise<{ app: PocketApp; didCommit: boolean }> {
  if (!opts.pending) {
    return { app, didCommit: false }
  }
  applyCreatePromptOnCommit(app)
  opts.onCommitStart?.(app)
  const stored = await opts.putApp(app)
  return { app: stored ? withStoredName(app, stored) : app, didCommit: true }
}

/** Create-guide: only advance past suggestModify when the agent run succeeded. */
export function shouldAdvanceCreateGuideModify(opts: {
  phaseAtSend: string | null | undefined
  runOk: boolean
}): boolean {
  return opts.phaseAtSend === 'suggestModify' && opts.runOk === true
}
