import type { PocketApp } from '../../types'
import { durableTreeIfReady } from '../durableStore/runtime.ts'
import { dropLastMatchingUserChat } from '../studio/createImTurns.ts'
import { lastMessageTime, shouldStartNewSegment } from './gap.ts'

export function segmentCutIsDue(
  app: PocketApp,
  running: boolean,
): boolean {
  return shouldStartNewSegment({
    now: Date.now(),
    lastMessageAt: lastMessageTime(app.messages),
    running,
    pendingAsk: Boolean(app.pendingAsk?.question || app.liveAsk?.question),
    pendingContinue: Boolean(app.pendingContinue),
  })
}

/**
 * Archive the live stretch before the new message is written.
 * `force` is the explicit "开始新对话" cut and still waits out a running turn.
 */
export async function cutStudioSegmentIfDue(
  app: PocketApp,
  opts: { force?: boolean; running: boolean },
): Promise<PocketApp> {
  if (!app.messages.length) return app
  if (opts.running) return app
  if (!opts.force && !segmentCutIsDue(app, false)) return app
  const tree = await durableTreeIfReady(true)
  if (!tree) {
    throw new Error('chat segment store is not ready')
  }
  const result = await tree.cutLiveChatSegment(app)
  if (result.cut && result.needsEvolve && result.sessionId) {
    await tree.noteChatSegmentEvolve(result.sessionId)
  }
  return result.app
}

/** Drop the optimistic user row so the cut archives only the previous stretch. */
export function appWithoutOptimisticSend<T extends PocketApp>(
  app: T,
  text: string,
): T {
  return dropLastMatchingUserChat(app, text.trim())
}
