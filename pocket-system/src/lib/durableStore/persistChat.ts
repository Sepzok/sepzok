import type { ChatImageAttachment, ChatMessage } from '../../types.ts'
import { writeBytesAtomic, writeText, type Vfs } from './vfs.ts'

const textEnc = new TextEncoder()
const textDec = new TextDecoder()

/** Per-message technical detail / attachment cap when writing chat.jsonl. */
export const CHAT_DETAIL_MAX_CHARS = 2_000

const DATA_URL_RE = /data:[^\s"'<>]*;base64,[A-Za-z0-9+/=\s]+/gi

export function clipChatText(text: string, max = CHAT_DETAIL_MAX_CHARS): string {
  const raw = String(text || '')
  if (raw.length <= max) return raw
  return `${raw.slice(0, Math.max(0, max - 1))}…`
}

/** Replace long data-URL payloads with a short placeholder (keeps the prefix). */
export function summarizeDataUrls(text: string): string {
  const raw = String(text || '')
  if (!raw.includes('data:') || !raw.includes(';base64,')) return raw
  return raw.replace(DATA_URL_RE, (blob) => {
    const comma = blob.indexOf(',')
    const head = comma >= 0 ? blob.slice(0, comma + 1) : 'data:'
    return `${head}…(${blob.length} chars)`
  })
}

const FILE_TOOL_HEAD_RE = /^(工具|Tool)\s+(write_file|edit_file)\b/m
const FILE_BODY_FIELD_RE =
  /"(?:contents|content|text|body|old_string|old_text|new_string|new_text)"\s*:/
const FILE_PATH_FIELD_RE = /"path"\s*:\s*"((?:\\.|[^"\\])*)"/
const DETAIL_TAIL_RE = /\n((?:结果|错误|Result|Error)\n[\s\S]*)$/

/** Drop write_file / edit_file bodies already parked in a stored detail block. */
export function persistableToolDetail(detail: string): string {
  const raw = String(detail || '')
  if (!raw) return raw
  const head = raw.match(FILE_TOOL_HEAD_RE)
  if (head && FILE_BODY_FIELD_RE.test(raw)) {
    const path = raw.match(FILE_PATH_FIELD_RE)?.[1]?.replace(/\\"/g, '"') || ''
    const args = JSON.stringify({
      ...(path ? { path } : {}),
      chars: raw.length,
    })
    const argsLine = head[1] === 'Tool' ? `Args ${args}` : `参数 ${args}`
    const tail = raw.match(DETAIL_TAIL_RE)?.[1]
    return clipChatText(
      tail ? `${head[0]}\n${argsLine}\n${tail}` : `${head[0]}\n${argsLine}`,
    )
  }
  return clipChatText(summarizeDataUrls(raw))
}

export function persistableChatMessage(message: ChatMessage): ChatMessage {
  const detail = message.detail
  const attachments = message.attachments
  let next: ChatMessage = message
  if (typeof detail === 'string' && detail) {
    const clipped = persistableToolDetail(detail)
    if (clipped !== detail) next = { ...next, detail: clipped }
  }
  if (attachments?.length) {
    const slim: ChatImageAttachment[] = attachments.map((row) => {
      const url = row.dataUrl || ''
      if (!url || url.length <= 64) return row
      return {
        ...row,
        dataUrl: `${url.slice(0, 24)}…(${url.length} chars)`,
      }
    })
    const changed = slim.some((row, i) => row.dataUrl !== attachments[i]?.dataUrl)
    if (changed) next = { ...next, attachments: slim }
  }
  return next
}

function slimChatLine(line: string): { message: ChatMessage; dirty: boolean } {
  const raw = JSON.parse(line) as ChatMessage
  const slim = persistableChatMessage(raw)
  return { message: slim, dirty: slim !== raw }
}

/** Decode chat.jsonl bytes one line at a time — never keep the whole UTF-16 file. */
export function decodeChatBytes(bytes: Uint8Array | null): {
  messages: ChatMessage[]
  dirty: boolean
} {
  if (!bytes?.byteLength) return { messages: [], dirty: false }
  const messages: ChatMessage[] = []
  let dirty = false
  let start = 0
  for (let i = 0; i <= bytes.byteLength; i++) {
    if (i < bytes.byteLength && bytes[i] !== 10) continue
    if (i > start) {
      const line = textDec.decode(bytes.subarray(start, i)).replace(/\r$/, '')
      if (line.trim()) {
        const slim = slimChatLine(line)
        if (slim.dirty) dirty = true
        messages.push(slim.message)
      }
    }
    start = i + 1
  }
  return { messages, dirty }
}

/** Decode chat.jsonl. Fat tool details become persistable copies. */
export function decodeChatJsonl(text: string | null): {
  messages: ChatMessage[]
  dirty: boolean
} {
  if (!text) return { messages: [], dirty: false }
  return decodeChatBytes(textEnc.encode(text))
}

/** JSONL lines. Callers must not join then encode a raw (unclipped) transcript. */
export function encodeChatLines(messages: ChatMessage[]): string[] {
  if (!messages.length) return []
  return messages.map((m) => JSON.stringify(persistableChatMessage(m)))
}

export async function writeChatJsonl(
  vfs: Vfs,
  path: string,
  messages: ChatMessage[],
): Promise<void> {
  const lines = encodeChatLines(messages)
  if (!lines.length) {
    await writeText(vfs, path, '')
    return
  }
  const existing = await vfs.readBytes(path)
  if (existing && existing.byteLength) {
    const prevText = textDec.decode(existing)
    const trimmed = prevText.endsWith('\n') ? prevText.slice(0, -1) : prevText
    const prevLines = trimmed ? trimmed.split('\n') : []
    const prefix =
      prevLines.length <= lines.length &&
      prevLines.every((line, i) => line === lines[i])
    if (prefix && prevLines.length === lines.length) return
    if (prefix && prevLines.length > 0) {
      const suffix = `${lines.slice(prevLines.length).join('\n')}\n`
      const extra = textEnc.encode(
        prevText.endsWith('\n') ? suffix : `\n${suffix}`,
      )
      const out = new Uint8Array(existing.byteLength + extra.byteLength)
      out.set(existing, 0)
      out.set(extra, existing.byteLength)
      await writeBytesAtomic(vfs, path, out)
      return
    }
  }
  await writeText(vfs, path, `${lines.join('\n')}\n`)
}
