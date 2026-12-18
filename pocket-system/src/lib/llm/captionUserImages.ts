import type { ApiSettings } from '../../types'
import { assertPointsAvailable } from '../cloud/pointsSpendGuard.ts'
import {
  extractImageDataUrls,
  flattenToText,
  hasImageParts,
  isContentPartArray,
  textPart,
  USER_IMAGE_CAPTION_FOOTNOTE,
  USER_IMAGE_CAPTION_HEADING,
  USER_IMAGES_OMITTED_NOTE,
  VISUAL_CAPTION_PROMPT,
  type LlmChatMessage,
  type MessageContent,
} from './messageContent.ts'

export type CompleteVisionCaption = (opts: {
  settings: ApiSettings
  messages: LlmChatMessage[]
  signal?: AbortSignal
}) => Promise<string>

const captionCache = new Map<string, string>()
const CAPTION_CACHE_LIMIT = 8

function hashUrl(url: string): string {
  let h = 2166136261
  for (let i = 0; i < url.length; i += 1) {
    h ^= url.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return `${url.length.toString(16)}:${(h >>> 0).toString(16)}`
}

function cacheKey(urls: string[]): string {
  return urls.map(hashUrl).join('|')
}

function rememberCaption(key: string, caption: string): void {
  if (captionCache.has(key)) captionCache.delete(key)
  captionCache.set(key, caption)
  while (captionCache.size > CAPTION_CACHE_LIMIT) {
    const first = captionCache.keys().next().value
    if (first == null) break
    captionCache.delete(first)
  }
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

function captionBlock(caption: string): string {
  const body = caption.trim()
  if (!body) return USER_IMAGES_OMITTED_NOTE
  return `${USER_IMAGE_CAPTION_HEADING}\n${body}\n${USER_IMAGE_CAPTION_FOOTNOTE}`
}

function replaceNonToolImages(
  messages: LlmChatMessage[],
  replacement: string,
): LlmChatMessage[] {
  return messages.map((m) => {
    if (m.role === 'tool' || !hasImageParts(m.content ?? null)) return m
    const text = textPartsOnly(m.content ?? null)
    const next = [text, replacement].filter(Boolean).join('\n')
    return { ...m, content: next }
  })
}

function collectNonToolImageUrls(messages: LlmChatMessage[]): string[] {
  const out: string[] = []
  for (const m of messages) {
    if (m.role === 'tool') continue
    for (const url of extractImageDataUrls(m.content ?? null)) {
      if (!out.includes(url)) out.push(url)
    }
  }
  return out
}

function visualCaptionAllowed(
  dialogue: ApiSettings,
  visual: ApiSettings,
): boolean {
  if (
    (dialogue.aiTransport === 'ondevice' || dialogue.capability === 'slm') &&
    visual.aiTransport !== 'ondevice'
  ) {
    return false
  }
  return true
}

async function captionViaVisualSlot(options: {
  messages: LlmChatMessage[]
  settings: ApiSettings
  completeVision: CompleteVisionCaption
  signal?: AbortSignal
}): Promise<string | null> {
  const urls = collectNonToolImageUrls(options.messages)
  if (!urls.length) return null
  const hit = captionCache.get(cacheKey(urls))
  if (hit) return hit
  let visual: ApiSettings
  try {
    const { withResolvedModel } = await import('./resolveEffortModel.ts')
    visual = withResolvedModel(
      options.settings,
      options.settings.effortTier || 'standard',
      'visual_understanding',
    )
  } catch {
    return null
  }
  if (!visualCaptionAllowed(options.settings, visual)) return null
  const text = await options.completeVision({
    settings: visual,
    messages: [
      {
        role: 'user',
        content: [
          textPart(VISUAL_CAPTION_PROMPT),
          ...urls.map((url) => ({
            type: 'image_url' as const,
            image_url: { url },
          })),
        ],
      },
    ],
    signal: options.signal,
  })
  const caption = flattenToText(text).trim()
  if (!caption) return null
  rememberCaption(cacheKey(urls), caption)
  return caption
}

/**
 * Replace user/assistant image parts with a visual-slot caption, or an omit
 * note. Never leaves image_url on a non-vision dialogue model.
 */
export async function foldUserImagesForNonVision(options: {
  messages: LlmChatMessage[]
  settings: ApiSettings
  completeVision?: CompleteVisionCaption
  signal?: AbortSignal
}): Promise<LlmChatMessage[]> {
  const urls = collectNonToolImageUrls(options.messages)
  if (!urls.length) return options.messages
  let caption: string | null = null
  if (options.completeVision) {
    try {
      caption = await captionViaVisualSlot({
        messages: options.messages,
        settings: options.settings,
        completeVision: options.completeVision,
        signal: options.signal,
      })
    } catch {
      caption = null
    }
  }
  return replaceNonToolImages(
    options.messages,
    caption ? captionBlock(caption) : USER_IMAGES_OMITTED_NOTE,
  )
}

export async function completeVisionCaption(opts: {
  usageSource?: import('./usageSource.ts').UsageSource
  settings: ApiSettings
  messages: LlmChatMessage[]
  signal?: AbortSignal
}): Promise<string> {
  const { chatCompletions } = await import('../chatClient.ts')
  assertPointsAvailable({ surface: 'chat' })
  const result = await chatCompletions({
    usageSource: opts.usageSource,
    settings: opts.settings,
    messages: opts.messages as Parameters<typeof chatCompletions>[0]['messages'],
    skipPrepare: true,
    maxTokens: 320,
    thinking: 'disabled',
    signal: opts.signal,
  })
  const content = result.message?.content
  return typeof content === 'string' ? content : flattenToText(content)
}

export function resetCaptionCacheForTests(): void {
  captionCache.clear()
}
