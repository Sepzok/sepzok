import type { PocketApp } from '../types.ts'
import { conversationFromMessages } from './library/conversationMeta.ts'
import { mergePreservedCreatePlan } from './studio/createPlanState.ts'

export const RESTORE_POINT_PEEL_BATCH = 8

export function yieldListPeel(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => resolve())
      return
    }
    setTimeout(resolve, 0)
  })
}

/** Catalog row: name/icon/meta only. No bodies, chat, or restore marker. */
export function toListAppRow(app: PocketApp): PocketApp {
  const {
    restorePoint: _restorePoint,
    restorePointAt: _restorePointAt,
    files: _files,
    messages: _messages,
    createPlan: _createPlan,
    createDraft: _createDraft,
    taskBrief: _taskBrief,
    pendingAsk: _pendingAsk,
    liveAsk: _liveAsk,
    pendingContinue: _pendingContinue,
    sessionDiagnostics: _sessionDiagnostics,
    sessionUsage: _sessionUsage,
    sessionModel: _sessionModel,
    sessionModels: _sessionModels,
    sessionProviderId: _sessionProviderId,
    harnessSession: _harnessSession,
    ...rest
  } = app
  const conversation = app.conversation ?? conversationFromMessages(app.messages)
  return conversation
    ? { ...rest, files: {}, messages: [], conversation }
    : { ...rest, files: {}, messages: [] }
}

export function persistableAppRow(app: PocketApp): PocketApp {
  const { restorePoint, ...rest } = app
  if (restorePoint) {
    return { ...rest, restorePointAt: restorePoint.createdAt }
  }
  return rest
}

/** List rows have empty files+messages. Don't let a meta write wipe bodies. */
export function mergeListStubWrite(
  prev: PocketApp | undefined,
  incoming: PocketApp,
): PocketApp {
  if (!prev) return incoming
  let next = incoming
  const incomingEmptyFiles = Object.keys(incoming.files || {}).length === 0
  if (incomingEmptyFiles && Object.keys(prev.files || {}).length > 0) {
    next = { ...next, files: prev.files }
  }
  const incomingEmptyMessages = !(incoming.messages && incoming.messages.length)
  if (incomingEmptyMessages && prev.messages?.length) {
    next = { ...next, messages: prev.messages }
  }
  if (!incoming.conversation && prev.conversation) {
    next = { ...next, conversation: prev.conversation }
  }
  if (
    !incoming.restorePoint &&
    !incoming.restorePointAt &&
    (prev.restorePoint || prev.restorePointAt)
  ) {
    next = {
      ...next,
      restorePointAt: prev.restorePoint?.createdAt ?? prev.restorePointAt,
    }
  }
  if (incoming.quickActions === undefined && prev.quickActions?.length) {
    next = { ...next, quickActions: prev.quickActions }
  }
  if (incoming.ports === undefined && prev.ports?.length) {
    next = { ...next, ports: prev.ports }
  }
  if (incoming.createDraft === undefined && prev.createDraft) {
    next = { ...next, createDraft: prev.createDraft }
  }
  const createPlan = mergePreservedCreatePlan(
    prev.createPlan,
    incoming.createPlan,
  )
  if (createPlan !== incoming.createPlan) {
    next = { ...next, createPlan }
  }
  return next
}

/** Prefer the stored document; keep an in-memory draft that already has files. */
export function resolveHydratedApp(
  listed: PocketApp,
  stored: PocketApp | undefined,
): PocketApp | undefined {
  if (stored) return stored
  if (Object.keys(listed.files || {}).length > 0) return listed
  return undefined
}

/** Peel the live row. Skip if another write already dropped the embedded point. */
export function takeEmbeddedRestorePoint(live: PocketApp | undefined): {
  row: PocketApp
  point: NonNullable<PocketApp['restorePoint']>
} | null {
  if (!live?.restorePoint) return null
  return { row: persistableAppRow(live), point: live.restorePoint }
}
