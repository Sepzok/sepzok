import {
  LLM_IMAGE_MAX_COUNT,
  TOOL_SCREENSHOTS_OMITTED_NOTE,
  imagePart,
  textPart,
  type MessageContent,
} from '../llm/messageContent.ts'

export { TOOL_SCREENSHOTS_OMITTED_NOTE }

export function collectToolImageUrls(images?: string[]): string[] {
  return (images || [])
    .filter((u) => typeof u === 'string' && u.startsWith('data:image/'))
    .slice(0, LLM_IMAGE_MAX_COUNT)
}

/**
 * Tool-result content for the next LLM turn.
 * Vision models get multimodal parts; others keep text only so egress does not stop the run.
 */
export function buildToolResultContent(options: {
  content: string
  images?: string[]
  canReadImages: boolean
}): MessageContent {
  const images = collectToolImageUrls(options.images)
  if (!images.length) return options.content
  if (!options.canReadImages) {
    const body = options.content
    return body.includes(TOOL_SCREENSHOTS_OMITTED_NOTE)
      ? body
      : `${body}\n${TOOL_SCREENSHOTS_OMITTED_NOTE}`
  }
  try {
    return [textPart(options.content), ...images.map((u) => imagePart(u))]
  } catch {
    return `${options.content}\n（截图附带失败：已省略图片）`
  }
}
