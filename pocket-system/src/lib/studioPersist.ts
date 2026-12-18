import type { AppIcon, ChatMessage, PocketApp } from '../types'
import { keepCreateExecuteOnApp } from './studio/createPlan.ts'
import { isEmptyStarterApp } from './studio/emptyStarter.ts'
import { sessionDiagnosticsHasPayload } from './llm/sessionDiagnostics.ts'

let liveStudioAppId: string | null = null

/** Studio is mounted for this app; other writers must not putApp over in-flight files. */
export function setLiveStudioAppId(id: string | null): void {
  const next = String(id || '').trim()
  liveStudioAppId = next || null
}

export function isLiveStudioApp(id: string): boolean {
  return Boolean(liveStudioAppId) && liveStudioAppId === String(id || '').trim()
}

function isPlainUserChat(message: ChatMessage): boolean {
  return message.role === 'user' && (!message.kind || message.kind === 'chat')
}

/**
 * A newer snapshot that still shares message ids is a continuation.
 * Keep typed user chats the continuation missed. A full replace (no shared
 * ids) keeps the newer transcript as written.
 */
export function restoreLiveUserChats(
  live: readonly ChatMessage[],
  next: readonly ChatMessage[],
): ChatMessage[] {
  if (!live.length || !next.length) return next as ChatMessage[]
  const nextIds = new Set(next.map((message) => message.id))
  const liveIds = new Set(live.map((message) => message.id))
  let shared = false
  for (const id of nextIds) {
    if (liveIds.has(id)) {
      shared = true
      break
    }
  }
  if (!shared) return next as ChatMessage[]
  const missing = live.filter(
    (message) => isPlainUserChat(message) && !nextIds.has(message.id),
  )
  if (!missing.length) return next as ChatMessage[]
  const out = [...next]
  for (const message of missing) {
    const liveIdx = live.findIndex((row) => row.id === message.id)
    let insertAt = 0
    for (let i = 0; i < liveIdx; i += 1) {
      const at = out.findIndex((row) => row.id === live[i]?.id)
      if (at >= 0) insertAt = at + 1
    }
    out.splice(insertAt, 0, message)
  }
  return out
}

/** A persist snapshot taken before a newer local write must not drop that write. */
export function preferLiveStudioSnapshot<T extends PocketApp>(
  live: T,
  next: T,
): T {
  if (live.id !== next.id) return next
  if (live.updatedAt > next.updatedAt) {
    // A chat stamp bumps updatedAt on the blank starter still held in the ref.
    // That must not cover a page the run just merged from disk.
    const keepNextFiles =
      isEmptyStarterApp(live.files) && !isEmptyStarterApp(next.files)
    return {
      ...next,
      messages: live.messages,
      files: keepNextFiles ? next.files : live.files,
      name: live.name,
      nameIsAutomatic: live.nameIsAutomatic,
      createPlan: live.createPlan ?? next.createPlan,
    }
  }
  const messages = restoreLiveUserChats(live.messages, next.messages)
  if (messages === next.messages) return next
  return { ...next, messages }
}

/** Bump merged `updatedAt` past live so preferLiveStudioSnapshot keeps merged files. */
export function preferMergedRunFiles<T extends PocketApp>(live: T, merged: T): T {
  if (live.id !== merged.id) return merged
  let stampedAt = Date.now()
  if (stampedAt <= live.updatedAt) stampedAt = live.updatedAt + 1
  return preferLiveStudioSnapshot(live, { ...merged, updatedAt: stampedAt })
}

export function appendMessageToApp(
  base: PocketApp,
  msg: ChatMessage,
): PocketApp {
  return {
    ...base,
    messages: [...base.messages, msg],
    // Bump so adoptStudioAppSnapshot cannot wipe this with a same-updatedAt stale prop.
    updatedAt: Date.now(),
  }
}

/** Replace one transcript message by id; same reference when missing. */
export function replaceMessageInApp(
  base: PocketApp,
  messageId: string,
  patch: Partial<
    Pick<
      ChatMessage,
      'content' | 'detail' | 'choiceSnapshot' | 'choiceMode' | 'choiceSource'
    >
  >,
): PocketApp {
  const id = messageId.trim()
  if (!id) return base
  let changed = false
  const messages = base.messages.map((m) => {
    if (m.id !== id) return m
    const nextContent = patch.content !== undefined ? patch.content : m.content
    const nextDetail =
      patch.detail !== undefined ? patch.detail : m.detail
    const nextSnapshot =
      patch.choiceSnapshot !== undefined ? patch.choiceSnapshot : m.choiceSnapshot
    const nextMode =
      patch.choiceMode !== undefined ? patch.choiceMode : m.choiceMode
    const nextSource =
      patch.choiceSource !== undefined ? patch.choiceSource : m.choiceSource
    if (
      m.content === nextContent &&
      m.detail === nextDetail &&
      m.choiceSnapshot === nextSnapshot &&
      m.choiceMode === nextMode &&
      m.choiceSource === nextSource
    ) {
      return m
    }
    changed = true
    return {
      ...m,
      content: nextContent,
      ...(nextDetail ? { detail: nextDetail } : { detail: undefined }),
      ...(nextSnapshot ? { choiceSnapshot: nextSnapshot } : { choiceSnapshot: undefined }),
      ...(nextMode ? { choiceMode: nextMode } : {}),
      ...(nextSource ? { choiceSource: nextSource } : {}),
    }
  })
  return changed ? { ...base, messages, updatedAt: Date.now() } : base
}

/** Record a chosen prompt action; same reference when unchanged. */
export function markMessageActionTaken(
  base: PocketApp,
  messageId: string,
  actionId: string,
): PocketApp {
  const id = messageId.trim()
  const taken = actionId.trim()
  if (!id || !taken) return base
  let changed = false
  const messages = base.messages.map((m) => {
    if (m.id !== id || m.actionTaken === taken) return m
    changed = true
    return { ...m, actionTaken: taken }
  })
  return changed ? { ...base, messages } : base
}

/** Clear Studio chat transcript, task brief, session usage, and harness pointer; keeps files unchanged. */
export function clearAppMessages(base: PocketApp): PocketApp {
  if (
    base.messages.length === 0 &&
    !base.taskBrief &&
    !base.sessionUsage &&
    !base.sessionModel &&
    !base.sessionModels?.length &&
    !base.sessionProviderId &&
    !base.harnessSession &&
    !base.pendingAsk &&
    !base.pendingContinue &&
    !base.createPending &&
    !base.createDraft &&
    !sessionDiagnosticsHasPayload(base.sessionDiagnostics)
  ) {
    return base
  }
  return {
    ...base,
    messages: [],
    taskBrief: null,
    sessionUsage: undefined,
    sessionModel: undefined,
    sessionModels: undefined,
    sessionProviderId: undefined,
    harnessSession: undefined,
    pendingAsk: null,
    pendingContinue: null,
    createPending: undefined,
    createDraft: undefined,
    sessionDiagnostics: null,
  }
}

/**
 * Whether props/snapshot `incoming` should replace the in-flight `current` ref.
 * Prefer newer `updatedAt` so a slow React render cannot wipe a newer
 * chain write (e.g. user message + status) with a stale `app` prop.
 * Equal timestamps keep the in-flight ref (local transcript writes bump
 * `updatedAt` before putApp returns).
 */
function realAppOverEmptyStarter(current: PocketApp, incoming: PocketApp): boolean {
  return (
    incoming.id === current.id &&
    isEmptyStarterApp(current.files) &&
    !isEmptyStarterApp(incoming.files)
  )
}

function fileKeyCount(files: PocketApp['files'] | null | undefined): number {
  return Object.keys(files || {}).length
}

/**
 * Catalog rows carry meta only (`files: {}`) and the same `updatedAt` as disk.
 * That peel is not a newer edit. An older snapshot must not restore bodies
 * over a newer in-memory tree (including a wipe that already bumped the stamp).
 */
export function diskBodiesOverUnhydratedRow(
  current: PocketApp,
  incoming: PocketApp,
): boolean {
  if (incoming.id !== current.id) return false
  if (fileKeyCount(current.files) > 0) return false
  if (fileKeyCount(incoming.files) === 0) return false
  return incoming.updatedAt >= current.updatedAt
}

export function shouldAdoptAppSnapshot(
  current: PocketApp,
  incoming: PocketApp,
): boolean {
  if (incoming.id !== current.id) return true
  // A catalog row can still hold the blank starter after disk has the built
  // app. A later local stamp on that starter must not hide the disk body.
  if (realAppOverEmptyStarter(current, incoming)) return true
  if (diskBodiesOverUnhydratedRow(current, incoming)) return true
  return incoming.updatedAt > current.updatedAt
}

/** Replace the in-flight ref, but do not drop execute / confirm stamps. */
export function adoptStudioAppSnapshot(
  current: PocketApp,
  incoming: PocketApp,
): PocketApp {
  if (!shouldAdoptAppSnapshot(current, incoming)) {
    // Stale React props must not replace the ref, but they may still hold a
    // usable createPlan the ref lost after a native meta-only write. Fold that
    // plan back so confirm / hostProbe match the pin the user sees.
    return keepCreateExecuteOnApp(current, {
      ...current,
      createPlan: incoming.createPlan,
    })
  }
  if (realAppOverEmptyStarter(current, incoming)) {
    const messages = restoreLiveUserChats(
      current.messages || [],
      incoming.messages || [],
    )
    const next =
      messages === incoming.messages ? incoming : { ...incoming, messages }
    return keepCreateExecuteOnApp(current, next)
  }
  return keepCreateExecuteOnApp(current, incoming)
}

/**
 * Open / run started on a catalog peel (`files: {}`) whose chat stamp is newer
 * than disk. Still take disk bodies. Keep turns typed before hydrate returned.
 * A persisted wipe is already empty on disk, so this does not restore it.
 */
export function adoptDiskBodiesOntoUnhydrated(
  current: PocketApp,
  incoming: PocketApp,
): PocketApp {
  if (incoming.id !== current.id) return adoptStudioAppSnapshot(current, incoming)
  if (fileKeyCount(current.files) > 0 || fileKeyCount(incoming.files) === 0) {
    return adoptStudioAppSnapshot(current, incoming)
  }
  const live = current.messages || []
  const disk = incoming.messages || []
  let messages = disk
  if (live.length && !disk.length) messages = live
  else if (live.length && disk.length) {
    const diskIds = new Set(disk.map((message) => message.id))
    const extra = live.filter((message) => !diskIds.has(message.id))
    const restored = restoreLiveUserChats(live, disk)
    messages = extra.length
      ? restored.length > disk.length
        ? restored
        : [...disk, ...extra]
      : restored
  }
  const next: PocketApp = {
    ...incoming,
    messages,
    ...(current.updatedAt > incoming.updatedAt && current.name
      ? { name: current.name, nameIsAutomatic: current.nameIsAutomatic }
      : {}),
    updatedAt: Math.max(current.updatedAt || 0, incoming.updatedAt || 0),
  }
  return keepCreateExecuteOnApp(current, next)
}

/** Hydrate callback: peel always receives disk bodies; a real tree still uses stamps. */
export function adoptStudioHydrateSnapshot(
  current: PocketApp,
  incoming: PocketApp,
): PocketApp {
  if (
    incoming.id === current.id &&
    fileKeyCount(current.files) === 0 &&
    fileKeyCount(incoming.files) > 0
  ) {
    return adoptDiskBodiesOntoUnhydrated(current, incoming)
  }
  return adoptStudioAppSnapshot(current, incoming)
}

/** True when draft is empty or already matches the persisted name (no putApp needed). */
export function shouldSkipNameSave(
  currentName: string,
  draft: string,
): boolean {
  const name = draft.trim()
  return !name || name === currentName
}

/** Merge a trimmed name into `base`; returns same reference when unchanged. */
export function patchAppName(base: PocketApp, name: string, source: 'user' | 'agent' = 'user'): PocketApp {
  const trimmed = name.trim()
  if (!trimmed || trimmed === base.name) return base
  return { ...base, name: trimmed, nameIsAutomatic: source === 'user' ? false : base.nameIsAutomatic }
}

function sameAppIcon(a?: AppIcon, b?: AppIcon): boolean {
  if (!a && !b) return true
  if (!a || !b) return false
  return a.kind === b.kind && a.id === b.id && a.color === b.color && a.background === b.background
}

/** Set or clear catalog icon; same reference when unchanged. */
export function patchAppIcon(base: PocketApp, icon: AppIcon | null): PocketApp {
  if (icon === null) {
    if (!base.icon) return base
    const { icon: _drop, ...rest } = base
    return rest
  }
  if (sameAppIcon(base.icon, icon)) return base
  return { ...base, icon }
}

/**
 * Live Studio icon (`null` = cleared) wins; omitted live keeps `fallback`.
 * Persist writes omit `undefined` so a clear drops the meta field.
 */
export function resolvePersistedAppIcon(
  live: AppIcon | null | undefined,
  fallback?: AppIcon,
): AppIcon | undefined {
  if (live === null) return undefined
  if (live !== undefined) return live
  return fallback
}

/** Pin or clear this app's creation style; same reference when unchanged. */
export function patchAppStudioHarness(
  base: PocketApp,
  packId: string | undefined,
): PocketApp {
  const next = packId?.trim() || undefined
  if ((base.studioHarnessId || undefined) === next) return base
  if (!next) {
    const { studioHarnessId: _drop, ...rest } = base
    return rest
  }
  return { ...base, studioHarnessId: next }
}

/**
 * Recover a rejected persist chain so one failed putApp cannot block the
 * next Studio run (or later transcript lines).
 */
export function enqueuePersistChain(
  chain: Promise<void>,
  work: () => Promise<void>,
): Promise<void> {
  return chain.catch(() => {}).then(work)
}

/**
 * Prefer the live Studio ref when it is the same app and not older than the
 * send snapshot. Avoids a second run writing stale first-run files.
 */
export function resolveStudioRunBase(
  snapshot: PocketApp,
  live: PocketApp,
): PocketApp {
  if (live.id === snapshot.id && live.updatedAt >= snapshot.updatedAt) {
    return keepCreateExecuteOnApp(snapshot, live)
  }
  return snapshot
}
