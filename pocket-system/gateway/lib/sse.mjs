/**
 * Parse OpenAI-compatible chat.completion SSE chunks.
 * Exported for unit tests.
 */

/**
 * @param {string} line single SSE line (may include "data: " prefix)
 * @returns {{ done?: true, text?: string } | null}
 */
export function parseOpenAiSseDataLine(line) {
  const trimmed = String(line || '').trim()
  if (!trimmed) return null
  let data = trimmed
  if (data.startsWith('data:')) {
    data = data.slice(5).trim()
  }
  if (!data || data === '[DONE]') {
    return data === '[DONE]' ? { done: true } : null
  }
  try {
    const json = JSON.parse(data)
    const delta = json?.choices?.[0]?.delta?.content
    if (typeof delta === 'string' && delta.length) {
      return { text: delta }
    }
    return null
  } catch {
    return null
  }
}

/**
 * Feed a raw chunk of SSE text; return extracted deltas and leftover buffer.
 * @param {string} buffer
 * @param {string} chunk
 * @returns {{ buffer: string, deltas: string[], done: boolean }}
 */
export function consumeOpenAiSseBuffer(buffer, chunk) {
  let buf = String(buffer || '') + String(chunk || '')
  const lines = buf.split('\n')
  buf = lines.pop() || ''
  const deltas = []
  let done = false
  for (const line of lines) {
    const parsed = parseOpenAiSseDataLine(line)
    if (!parsed) continue
    if (parsed.done) {
      done = true
      continue
    }
    if (parsed.text) deltas.push(parsed.text)
  }
  return { buffer: buf, deltas, done }
}

/**
 * Generic JSON SSE: each `data:` line (except [DONE]) is one delta string.
 * @param {string} buffer
 * @param {string} chunk
 * @returns {{ buffer: string, deltas: string[], done: boolean }}
 */
export function consumeJsonSseBuffer(buffer, chunk) {
  let buf = String(buffer || '') + String(chunk || '')
  const lines = buf.split('\n')
  buf = lines.pop() || ''
  const deltas = []
  let done = false
  for (const line of lines) {
    const trimmed = String(line || '').trim()
    if (!trimmed.startsWith('data:')) continue
    const data = trimmed.slice(5).trim()
    if (!data) continue
    if (data === '[DONE]') {
      done = true
      continue
    }
    deltas.push(data)
  }
  return { buffer: buf, deltas, done }
}
