/**
 * Home dock camera: take one photo and leave it in the shared chat draft, so
 * the conversation that opens next already carries it and the user only has to
 * say what they want done with it.
 */
import { LLM_IMAGE_MAX_COUNT } from '../llm/messageContent.ts'
import { pickImageFiles } from '../pickImageFiles.ts'
import {
  readHostChatDraftImages,
  updateHostChatDraftImages,
} from './hostChatDraft.ts'

/** Resolves true when the conversation should open (a photo joined, or the draft is already full). */
export async function takeHomeChatPhoto(
  inputEl: HTMLInputElement,
): Promise<boolean> {
  const remain = LLM_IMAGE_MAX_COUNT - readHostChatDraftImages().length
  if (remain <= 0) return true
  const picked = await pickImageFiles({
    mode: 'camera',
    inputEl,
    maxCount: 1,
  })
  if (!picked.length) return false
  updateHostChatDraftImages((prev) => [...prev, ...picked])
  return true
}
