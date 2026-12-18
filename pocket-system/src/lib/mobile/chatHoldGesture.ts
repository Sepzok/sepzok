/**
 * Hold-to-open-chat then drag-to-voice FSM.
 * Not useLongPress: that cancels on ~1px move and eats the follow-up click.
 */

export type ChatHoldPhase =
  | 'idle'
  | 'pressing'
  | 'armed'
  | 'dragging'
  | 'voice_armed'

export type ChatHoldTarget =
  | { kind: 'voice' }
  | { kind: 'app'; appId: string }
  | {
      kind: 'sv'
      scopeKey: string
      spacePath: string
      title?: string
      peerOrigin?: string
      spaceId?: string
      workspaceSlot?: string
    }

export type ChatHoldHitRect = {
  left: number
  right: number
  top: number
  bottom: number
}

export type ChatHoldState = {
  phase: ChatHoldPhase
  pointerId: number | null
  originX: number
  originY: number
  x: number
  y: number
  target: ChatHoldTarget | null
  inputHit: ChatHoldHitRect | null
  /** Press began on the bottom composer, so the finger is already in the input. */
  fromInput: boolean
}

export const CHAT_HOLD_MS = 420
/** Stillness before arm; small move still counts as hold (unlike useLongPress). */
export const CHAT_HOLD_STILL_PX = 12

export function initialChatHoldState(): ChatHoldState {
  return {
    phase: 'idle',
    pointerId: null,
    originX: 0,
    originY: 0,
    x: 0,
    y: 0,
    target: null,
    inputHit: null,
    fromInput: false,
  }
}

export function beginChatHoldPress(
  pointerId: number,
  x: number,
  y: number,
  target: ChatHoldTarget,
  fromInput = false,
): ChatHoldState {
  return {
    phase: 'pressing',
    pointerId,
    originX: x,
    originY: y,
    x,
    y,
    target,
    inputHit: null,
    fromInput,
  }
}

/** Finger moved too far before threshold → cancel (treat as scroll / tap). */
export function chatHoldShouldCancelBeforeArm(
  state: ChatHoldState,
  x: number,
  y: number,
): boolean {
  if (state.phase !== 'pressing') return false
  const dx = x - state.originX
  const dy = y - state.originY
  return dx * dx + dy * dy > CHAT_HOLD_STILL_PX * CHAT_HOLD_STILL_PX
}

export function armChatHold(state: ChatHoldState): ChatHoldState {
  if (state.phase !== 'pressing' || !state.target) return state
  // Bottom press: the opened composer is already under the finger.
  return { ...state, phase: state.fromInput ? 'voice_armed' : 'armed' }
}

export function moveChatHold(
  state: ChatHoldState,
  x: number,
  y: number,
  inputHit: ChatHoldHitRect | null,
): ChatHoldState {
  if (
    state.phase !== 'armed' &&
    state.phase !== 'dragging' &&
    state.phase !== 'voice_armed'
  ) {
    return state
  }
  const inHit = Boolean(
    inputHit &&
      x >= inputHit.left &&
      x <= inputHit.right &&
      y >= inputHit.top &&
      y <= inputHit.bottom,
  )
  // Bottom press stays in the input until the finger moves above it.
  // Before the page composer exists, there is no rect yet — keep voice.
  const stillOnBottom =
    state.fromInput && (inputHit == null || y >= inputHit.top)
  return {
    ...state,
    x,
    y,
    inputHit,
    phase: inHit || stillOnBottom ? 'voice_armed' : 'dragging',
  }
}

export type ChatHoldReleaseResult =
  | { action: 'cancel' }
  | { action: 'open_only'; target: ChatHoldTarget }
  | { action: 'open_voice'; target: ChatHoldTarget }

export function resolveChatHoldRelease(
  state: ChatHoldState,
): ChatHoldReleaseResult {
  if (state.phase === 'idle' || state.phase === 'pressing' || !state.target) {
    return { action: 'cancel' }
  }
  if (state.phase === 'voice_armed') {
    return { action: 'open_voice', target: state.target }
  }
  return { action: 'open_only', target: state.target }
}

export function pointInRect(
  x: number,
  y: number,
  rect: ChatHoldHitRect | null | undefined,
): boolean {
  if (!rect) return false
  return (
    x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom
  )
}
