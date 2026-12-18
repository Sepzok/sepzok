/**
 * Official DEV overlay lab. Park a Studio overlay without a live create run.
 * Add new ids to PARKED_OVERLAY_REPLAY_IDS when a new debug scene is needed.
 * Query: ?pocket-parked-overlay=<id>
 * Probe: window.__sepzokHostProbe.parkedOverlay()
 */
import { buildEmptyApp } from '../durableStore/emptyApp.ts'
import {
  publishStudioSession,
  readStudioSession,
  registerStudioSessionActions,
  type StudioLiveSnapshot,
} from './session.ts'
import type { PocketApp } from '../../types.ts'

export const PARKED_OVERLAY_REPLAY_QUERY = 'pocket-parked-overlay'
export const PARKED_OVERLAY_REPLAY_IDS = ['edge', 'multi', 'continues'] as const
export type ParkedOverlayReplayId = (typeof PARKED_OVERLAY_REPLAY_IDS)[number]

export const PARKED_OVERLAY_EDGE_APP_ID = 'parked-overlay-edge'
export const PARKED_OVERLAY_EDGE_APP_NAME = 'Quick Key Finder'
export const PARKED_OVERLAY_BUSY_APP_ID = 'parked-overlay-busy'
export const PARKED_OVERLAY_BUSY_APP_NAME = 'Expense Notes'
export const PARKED_OVERLAY_CONTINUE_APP_ID = 'parked-overlay-continue'
export const PARKED_OVERLAY_CONTINUE_APP_NAME = 'Daily Journal'
export const PARKED_OVERLAY_CONTINUE_SPEECH = '这一轮还可以再改'
export const PARKED_OVERLAY_CONTINUE_B_APP_ID = 'parked-overlay-continue-b'
export const PARKED_OVERLAY_CONTINUE_B_APP_NAME = 'Weekly Plan'
export const PARKED_OVERLAY_CONTINUE_B_SPEECH = '另一路也问要不要继续'

export type ParkedOverlayReplayFixture = {
  id: ParkedOverlayReplayId
  app: PocketApp
  snapshot: StudioLiveSnapshot
}

let installer: (() => boolean) | null = null

export function isParkedOverlayReplayId(
  value: string,
): value is ParkedOverlayReplayId {
  return (PARKED_OVERLAY_REPLAY_IDS as readonly string[]).includes(value)
}

/** DEV overlay fixtures are parked rows only. Do not mount Studio for them. */
export function isParkedOverlayReplayAppId(appId: string): boolean {
  return (
    appId === PARKED_OVERLAY_EDGE_APP_ID ||
    appId === PARKED_OVERLAY_BUSY_APP_ID ||
    appId === PARKED_OVERLAY_CONTINUE_APP_ID ||
    appId === PARKED_OVERLAY_CONTINUE_B_APP_ID
  )
}

export function readParkedOverlayReplayQuery(
  search = typeof location !== 'undefined' ? location.search : '',
): ParkedOverlayReplayId | null {
  const raw = new URLSearchParams(
    search.startsWith('?') ? search : `?${search}`,
  ).get(PARKED_OVERLAY_REPLAY_QUERY)
  const id = raw?.trim() ?? ''
  return isParkedOverlayReplayId(id) ? id : null
}

/** DEV query only. Production builds ignore the param. */
export function startParkedOverlayReplayFromQuery(opts?: {
  search?: string
  dev?: boolean
}): ParkedOverlayReplayId | null {
  const dev =
    opts?.dev ??
    (typeof import.meta !== 'undefined' && import.meta.env?.DEV === true)
  if (!dev) return null
  return readParkedOverlayReplayQuery(opts?.search)
}

function replayFixture(
  id: ParkedOverlayReplayId,
  appId: string,
  appName: string,
  snapshot: Omit<StudioLiveSnapshot, 'appId' | 'appName'>,
): ParkedOverlayReplayFixture {
  const app = buildEmptyApp({
    id: appId,
    name: appName,
    hint: 'Parked overlay fixture.',
  })
  return {
    id,
    app,
    snapshot: {
      ...snapshot,
      appId: app.id,
      appName: app.name,
    },
  }
}

function continueFixture(
  id: ParkedOverlayReplayId,
  appId: string,
  appName: string,
  text: string,
): ParkedOverlayReplayFixture {
  return replayFixture(id, appId, appName, {
    busy: false,
    awaitingUser: false,
    pendingContinue: true,
    hudPhase: null,
    softProgress: 0,
    speech: { kind: 'continue', text },
    speechAsk: null,
    bubbleOpen: true,
    speechMuted: false,
  })
}

export function loadParkedOverlayReplays(
  id: ParkedOverlayReplayId,
): ParkedOverlayReplayFixture[] {
  const ask = replayFixture(id, PARKED_OVERLAY_EDGE_APP_ID, PARKED_OVERLAY_EDGE_APP_NAME, {
    busy: false,
    awaitingUser: true,
    pendingContinue: false,
    hudPhase: null,
    softProgress: 0,
    speech: { kind: 'ask', text: '用列表还是卡片？' },
    speechAsk: {
      question: '用列表还是卡片？',
      options: ['列表', '卡片'],
    },
    bubbleOpen: true,
    speechMuted: false,
  })
  const continueA = continueFixture(
    id,
    PARKED_OVERLAY_CONTINUE_APP_ID,
    PARKED_OVERLAY_CONTINUE_APP_NAME,
    PARKED_OVERLAY_CONTINUE_SPEECH,
  )
  const continueB = continueFixture(
    id,
    PARKED_OVERLAY_CONTINUE_B_APP_ID,
    PARKED_OVERLAY_CONTINUE_B_APP_NAME,
    PARKED_OVERLAY_CONTINUE_B_SPEECH,
  )
  if (id === 'edge') return [ask]
  if (id === 'continues') return [continueA, continueB]
  return [
    replayFixture(id, PARKED_OVERLAY_BUSY_APP_ID, PARKED_OVERLAY_BUSY_APP_NAME, {
      busy: true,
      awaitingUser: false,
      pendingContinue: false,
      hudPhase: null,
      softProgress: 0.4,
      speech: { kind: 'status', text: '正在改列表' },
      speechAsk: null,
      bubbleOpen: false,
      speechMuted: false,
    }),
    ask,
    continueA,
  ]
}

export function loadParkedOverlayReplay(
  id: ParkedOverlayReplayId,
): ParkedOverlayReplayFixture {
  return loadParkedOverlayReplays(id)[0]
}

function closeParkedOverlayReplay(appId: string, mute: boolean): void {
  const cur = readStudioSession(appId)
  if (!cur) return
  publishStudioSession(appId, {
    ...cur,
    awaitingUser: mute ? cur.awaitingUser : false,
    pendingContinue: mute ? cur.pendingContinue : false,
    speechMuted: mute ? true : cur.speechMuted,
    bubbleOpen: false,
    speech: mute ? cur.speech : null,
    speechAsk: mute ? cur.speechAsk : null,
  })
}

const replayApps = new Map<string, PocketApp>()

/** App row for a DEV parked replay, when the home catalog snapshot is older. */
export function parkedReplayApp(appId: string) {
  return replayApps.get(appId) ?? null
}

export function publishParkedOverlayReplays(
  fixtures: readonly ParkedOverlayReplayFixture[],
): void {
  for (const fixture of fixtures) {
    replayApps.set(fixture.app.id, fixture.app)
    const appId = fixture.app.id
    registerStudioSessionActions(appId, {
      onDismissAsk: () => closeParkedOverlayReplay(appId, false),
      onDismissContinue: () => closeParkedOverlayReplay(appId, false),
      onContinue: () => closeParkedOverlayReplay(appId, false),
      onSpeechSnooze: () => closeParkedOverlayReplay(appId, true),
    })
    publishStudioSession(appId, fixture.snapshot)
  }
}

export function publishParkedOverlayReplay(
  fixture: ParkedOverlayReplayFixture,
): void {
  publishParkedOverlayReplays([fixture])
}

export function bindParkedOverlayReplayInstaller(
  fn: (() => boolean) | null,
): void {
  installer = fn
}

export function applyBoundParkedOverlayReplay(): {
  ok: boolean
  id?: ParkedOverlayReplayId
  error?: 'unbound'
} {
  if (!installer) return { ok: false, error: 'unbound' }
  return installer()
    ? { ok: true, id: 'edge' }
    : { ok: false, error: 'unbound' }
}
