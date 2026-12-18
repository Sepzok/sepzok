import type { ApiSettings } from '../../types'
import {
  foldUserImagesForNonVision,
  type CompleteVisionCaption,
} from './captionUserImages.ts'
import { downscaleImageDataUrl } from './downscaleImageDataUrl.ts'
import {
  assertImageDataUrl,
  extractImageDataUrls,
  hasImageParts,
  isContentPartArray,
  messagesHaveImages,
  type ContentPart,
  type LlmChatMessage,
  type MessageContent,
  TOOL_SCREENSHOTS_OMITTED_NOTE,
} from './messageContent.ts'
import { providerSupportsVision } from './visionCapability.ts'

function validateMessageImages(messages: LlmChatMessage[]): void {
  for (const m of messages) {
    for (const url of extractImageDataUrls(m.content ?? null)) {
      assertImageDataUrl(url)
    }
  }
}

async function downscaleMessageImages(
  messages: LlmChatMessage[],
): Promise<LlmChatMessage[]> {
  const out: LlmChatMessage[] = []
  for (const m of messages) {
    const content = m.content ?? null
    if (!isContentPartArray(content) || !hasImageParts(content)) {
      out.push(m)
      continue
    }
    const parts: ContentPart[] = []
    for (const p of content) {
      if (!p || p.type !== 'image_url') {
        parts.push(p)
        continue
      }
      const url = p.image_url?.url
      if (typeof url !== 'string' || !url.trim()) {
        parts.push(p)
        continue
      }
      const nextUrl = await downscaleImageDataUrl(url)
      assertImageDataUrl(nextUrl)
      parts.push({ type: 'image_url', image_url: { url: nextUrl } })
    }
    out.push({ ...m, content: parts })
  }
  return out
}

function messagesHaveNonToolImages(messages: LlmChatMessage[]): boolean {
  return messages.some(
    (m) => m.role !== 'tool' && hasImageParts(m.content ?? null),
  )
}

function textPartsOnly(content: MessageContent): string {
  if (content == null) return ''
  if (typeof content === 'string') return content
  if (!isContentPartArray(content)) return ''
  return content
    .map((p) =>
      p && p.type === 'text' && typeof p.text === 'string' ? p.text : '',
    )
    .filter(Boolean)
    .join('\n')
}

function stripToolRoleImages(messages: LlmChatMessage[]): LlmChatMessage[] {
  return messages.map((m) => {
    if (m.role !== 'tool' || !hasImageParts(m.content ?? null)) return m
    const text = textPartsOnly(m.content ?? null)
    const next = text.includes(TOOL_SCREENSHOTS_OMITTED_NOTE)
      ? text
      : `${text}\n${TOOL_SCREENSHOTS_OMITTED_NOTE}`
    return { ...m, content: next }
  })
}

/**
 * Unified egress prepare:
 * - no images → passthrough
 * - images → downscale large data URLs, then:
 *   - selected model has visual_understanding (or legacy pocket_proxy) → keep parts
 *   - tool-only screenshots on a non-vision model → drop image parts
 *   - user/assistant images on a non-vision model → caption via visual slot
 *     (or omit). Never send image_url to the dialogue model.
 */
export async function prepareMessagesForLlm(options: {
  messages: LlmChatMessage[]
  settings: ApiSettings
  signal?: AbortSignal
  completeVision?: CompleteVisionCaption
}): Promise<LlmChatMessage[]> {
  const { messages, settings } = options
  if (!messagesHaveImages(messages)) return messages

  if (!providerSupportsVision(settings)) {
    const folded = messagesHaveNonToolImages(messages)
      ? await foldUserImagesForNonVision({
          messages,
          settings,
          completeVision: options.completeVision,
          signal: options.signal,
        })
      : messages
    return stripToolRoleImages(folded)
  }

  validateMessageImages(messages)
  return downscaleMessageImages(messages)
}

export function contentNeedsPrepare(content: MessageContent): boolean {
  return hasImageParts(content)
}
