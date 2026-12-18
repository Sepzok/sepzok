import {
  cloudSubmitReplyReaction,
  type ReplyReactionSurface,
} from '../cloud/index.ts'
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'

const MARK_VALUE = '1'

function fnv1a32(text: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

/** Local dedupe key only; reply text is not uploaded with the reaction. */
export function replyReactionKey(reply: string): string {
  const hex = fnv1a32(reply).toString(16).padStart(8, '0')
  return `sepzok.reply.helpful.${hex}`
}

export function isReplyHelpfulMarked(reply: string): boolean {
  return hostStorageGet(replyReactionKey(reply)) === MARK_VALUE
}

export function markReplyHelpful(reply: string): void {
  hostStorageSet(replyReactionKey(reply), MARK_VALUE)
}

export async function sendReplyHelpful(input: {
  reply: string
  surface: ReplyReactionSurface
  submit?: (opts: { surface: ReplyReactionSurface }) => Promise<void>
}): Promise<'sent' | 'already'> {
  if (isReplyHelpfulMarked(input.reply)) {
    return 'already'
  }
  const submit = input.submit ?? cloudSubmitReplyReaction
  await submit({ surface: input.surface })
  markReplyHelpful(input.reply)
  return 'sent'
}

export type { ReplyReactionSurface }