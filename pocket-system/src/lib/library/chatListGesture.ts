export const CHAT_SWIPE_ACTION_WIDTH = 80
export const CHAT_SWIPE_LOCK_PX = 10
export const CHAT_SWIPE_SNAP_PX = 36

export type ChatSwipeAxis = 'none' | 'x' | 'y'

export function classifyChatSwipeAxis(
  dx: number,
  dy: number,
  slop = CHAT_SWIPE_LOCK_PX,
): ChatSwipeAxis {
  if (Math.abs(dx) < slop && Math.abs(dy) < slop) return 'none'
  return Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y'
}

export function clampChatSwipeX(
  dx: number,
  actionWidth = CHAT_SWIPE_ACTION_WIDTH,
): number {
  if (dx > 0) return 0
  return Math.max(-actionWidth, dx)
}

export function snapChatSwipeOpen(
  x: number,
  actionWidth = CHAT_SWIPE_ACTION_WIDTH,
  snap = CHAT_SWIPE_SNAP_PX,
): boolean {
  return x <= -snap || x <= -actionWidth / 2
}

export type ChatsListGesture = 'primary' | 'toggle' | 'open-sheet' | 'ignore'

export function resolveChatsListGesture(input: {
  selectMode: boolean
  kind: 'tap' | 'long-press'
}): ChatsListGesture {
  if (input.selectMode) return input.kind === 'tap' ? 'toggle' : 'ignore'
  if (input.kind === 'long-press') return 'open-sheet'
  return 'primary'
}
