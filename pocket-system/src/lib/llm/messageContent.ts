/** OpenAI-compatible multimodal content helpers for chat messages. */

export const LLM_IMAGE_MAX_BYTES = 4 * 1024 * 1024
export const LLM_IMAGE_MAX_COUNT = 4

/** Tool screenshots omitted because the selected model cannot read images. */
export const TOOL_SCREENSHOTS_OMITTED_NOTE =
  '当前模型不能识图，已省略测试截图；请仅根据文字测试结果继续修改。'

/** User attachments omitted because the dialogue model cannot read images. */
export const USER_IMAGES_OMITTED_NOTE =
  '当前对话模型不能识图。附图已省略；请根据文字继续，不要反复尝试看图。'

export const USER_IMAGE_CAPTION_HEADING = '【附图说明】'

export const USER_IMAGE_CAPTION_FOOTNOTE =
  '（当前对话模型不能直接看图，请根据这段说明继续，不要反复识图。）'

export const VISUAL_CAPTION_PROMPT =
  '用一两句话描述这些图片里和用户任务有关的内容。不要寒暄。'

export type TextContentPart = { type: 'text'; text: string }
export type ImageUrlContentPart = {
  type: 'image_url'
  image_url: { url: string }
}
export type ContentPart = TextContentPart | ImageUrlContentPart

export type MessageContent = string | ContentPart[] | null

export type LlmChatMessage = {
  role: 'system' | 'user' | 'assistant' | 'tool' | string
  content: MessageContent
  tool_calls?: unknown
  tool_call_id?: string
  [key: string]: unknown
}

export function isContentPartArray(content: unknown): content is ContentPart[] {
  return Array.isArray(content)
}

export function hasImageParts(content: MessageContent): boolean {
  if (!isContentPartArray(content)) return false
  return content.some((p) => p && p.type === 'image_url')
}

export function flattenToText(content: MessageContent): string {
  if (content == null) return ''
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content
    .map((p) => {
      if (!p || typeof p !== 'object') return ''
      if (p.type === 'text' && typeof p.text === 'string') return p.text
      if (p.type === 'image_url') return '[图片]'
      return ''
    })
    .filter(Boolean)
    .join('\n')
}

export function extractImageDataUrls(content: MessageContent): string[] {
  if (!isContentPartArray(content)) return []
  const out: string[] = []
  for (const p of content) {
    if (p?.type !== 'image_url') continue
    const url = p.image_url?.url
    if (typeof url === 'string' && url.trim()) out.push(url.trim())
  }
  return out
}

/** Approximate byte size of a data URL (base64 payload). */
export function estimateDataUrlBytes(dataUrl: string): number {
  const i = dataUrl.indexOf('base64,')
  if (i < 0) return dataUrl.length
  const b64 = dataUrl.slice(i + 'base64,'.length).replace(/\s/g, '')
  return Math.floor((b64.length * 3) / 4)
}

/** Format / HEIC only — do not use this to reject typical camera JPEGs. */
export function assertImageDataUrlFormat(dataUrl: string): void {
  const trimmed = dataUrl.trim()
  if (!trimmed.startsWith('data:image/')) {
    throw new Error('图片须为 data:image/*;base64,... 格式')
  }
  if (!/;base64,/i.test(trimmed)) {
    throw new Error('图片 dataUrl 须为 base64 编码')
  }
  if (/^data:image\/heic/i.test(trimmed) || /^data:image\/heif/i.test(trimmed)) {
    throw new Error('暂不支持 HEIC/HEIF，请改用 JPG 或 PNG')
  }
}

/** LLM egress: format plus the ~4MB model / proxy cap. */
export function assertImageDataUrl(dataUrl: string): void {
  assertImageDataUrlFormat(dataUrl)
  if (estimateDataUrlBytes(dataUrl.trim()) > LLM_IMAGE_MAX_BYTES) {
    throw new Error('图片过大（超过约 4MB）')
  }
}

export function textPart(text: string): TextContentPart {
  return { type: 'text', text }
}

export function imagePart(dataUrl: string): ImageUrlContentPart {
  assertImageDataUrl(dataUrl)
  return { type: 'image_url', image_url: { url: dataUrl.trim() } }
}

/** Build user content from text + data URLs (max LLM_IMAGE_MAX_COUNT). */
export function buildUserContentWithImages(
  text: string,
  dataUrls: string[],
): MessageContent {
  const urls = dataUrls.slice(0, LLM_IMAGE_MAX_COUNT)
  if (!urls.length) return text
  for (const u of urls) assertImageDataUrl(u)
  const parts: ContentPart[] = []
  const trimmed = text.trim()
  if (trimmed) parts.push(textPart(trimmed))
  for (const u of urls) parts.push(imagePart(u))
  if (!parts.length) parts.push(textPart(''))
  return parts
}

/**
 * Normalize messages for the HTTP API: leave multimodal arrays as-is;
 * coerce null content to empty string for non-assistant roles when needed.
 */
export function toApiMessages(
  messages: LlmChatMessage[],
): Array<Record<string, unknown>> {
  return messages.map((m) => {
    const row: Record<string, unknown> = { ...m }
    if (m.content == null) {
      row.content = m.role === 'assistant' ? null : ''
    }
    return row
  })
}

export function messagesHaveImages(
  messages: Array<{ content?: MessageContent }>,
): boolean {
  return messages.some((m) => hasImageParts(m.content ?? null))
}
