import type { PocketApp } from '../../types.ts'
import { buildImeKeyboardDocument } from './imeClaim.ts'
import {
  canUseSpeechImeHost,
  claimSpeechImeKeyboard,
  readSpeechImeStatus,
  setCurrentSpeechImeKeyboard,
  type KeyboardAppClaim,
  type SpeechImeSnapshot,
} from './speechBridge.generated.ts'

export type KeyboardSettingsRow = {
  appId: string
  title: string
  claimed: boolean
}

/** Import / persist: only `true` is eligibility. */
export function normalizeAcceptKeyboard(value: unknown): true | undefined {
  return value === true ? true : undefined
}

/** set_meta: `true` or throw. Caller maps `null` to clear. */
export function normalizeAcceptKeyboardArg(raw: unknown): true {
  if (raw !== true) {
    throw new Error('acceptKeyboard 须为 true，或传 null 清除')
  }
  return true
}

export function appAcceptsKeyboard(
  app: Pick<PocketApp, 'acceptKeyboard' | 'archivedAt'>,
): boolean {
  return (
    app.acceptKeyboard === true &&
    !(typeof app.archivedAt === 'number' && app.archivedAt > 0)
  )
}

export function listKeyboardEligibleApps(apps: PocketApp[]): PocketApp[] {
  return apps.filter((app) => appAcceptsKeyboard(app))
}

/** Claimed rows stay even without meta. Eligible-only rows appear for pick. */
export function mergeKeyboardSettingsRows(input: {
  claimed: KeyboardAppClaim[]
  eligible: Array<{ id: string; name: string }>
}): KeyboardSettingsRow[] {
  const claimedIds = new Set<string>()
  const rows: KeyboardSettingsRow[] = []
  for (const claim of input.claimed) {
    const appId = claim.appId.trim()
    if (!appId || claimedIds.has(appId)) continue
    claimedIds.add(appId)
    const live = input.eligible.find((app) => app.id === appId)
    rows.push({
      appId,
      title: (live?.name || claim.title || appId).trim() || appId,
      claimed: true,
    })
  }
  const extra = input.eligible
    .filter((app) => app.id && !claimedIds.has(app.id))
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, 'zh'))
  for (const app of extra) {
    rows.push({
      appId: app.id,
      title: app.name.trim() || app.id,
      claimed: false,
    })
  }
  return rows
}

export function isKeyboardClaimed(
  claimed: KeyboardAppClaim[],
  appId: string,
): boolean {
  const id = appId.trim()
  return id.length > 0 && claimed.some((row) => row.appId === id)
}

export function snapshotKeyboardApp(
  app: Pick<PocketApp, 'id' | 'files' | 'entry'>,
): SpeechImeSnapshot {
  const html = buildImeKeyboardDocument({
    appId: app.id,
    files: app.files,
    entry: app.entry,
  })
  return claimSpeechImeKeyboard(app.id, html)
}

/** Settings pick: snapshot then make current. */
export function selectKeyboardApp(
  app: Pick<PocketApp, 'id' | 'files' | 'entry'>,
): SpeechImeSnapshot {
  snapshotKeyboardApp(app)
  return setCurrentSpeechImeKeyboard(app.id)
}

export function keyboardDocumentSourceChanged(
  prev: Pick<PocketApp, 'files' | 'entry'> | null | undefined,
  next: Pick<PocketApp, 'files' | 'entry'>,
): boolean {
  if (!next.files) return false
  if (!prev?.files) return true
  if ((prev.entry || 'index.html') !== (next.entry || 'index.html')) return true
  return JSON.stringify(prev.files) !== JSON.stringify(next.files)
}

/** Already occupied → rewrite the IME document. Never registers a new claim. */
export function refreshClaimedKeyboardSnapshot(
  app: Pick<PocketApp, 'id' | 'files' | 'entry'>,
): void {
  if (!canUseSpeechImeHost()) return
  const id = app.id.trim()
  if (!id || !app.files) return
  const snap = readSpeechImeStatus()
  if (!isKeyboardClaimed(snap.keyboardApps, id)) return
  snapshotKeyboardApp(app)
}
