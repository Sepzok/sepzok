/**
 * Official CloudBase HTTP: text-type (application/json) bodies cap at 100KB.
 * One wire format avoids that — always application/octet-stream + raw JSON.
 * Used by official AI, diagnostic intake, and speech ASR (WAV base64).
 * No gzip, no Content-Encoding, no size-based switching.
 */

import { isNativeShell } from '../a2hs.ts'
import { maybeRecordWebviewEncodeHeapSample } from '../studio/heapCompact.ts'

/** CloudBase non-text function body cap. */
export const OFFICIAL_LLM_HTTP_MAX_BYTES = 6 * 1024 * 1024
/** Headroom under the 6MB cap (headers / gateway rounding). */
export const OFFICIAL_LLM_HTTP_SAFE_BODY_BYTES = 5 * 1024 * 1024
/** Raw messages JSON target (leaves room for tools + envelope). */
export const OFFICIAL_LLM_CONTEXT_JSON_BYTE_BUDGET = 4 * 1024 * 1024
/**
 * Slack for assembling messages JSON **inside the same V8 that already
 * holds the web-loop working set**. Not a product cap for the installed
 * native loop (that path assembles in ART / org.json and must not call this).
 */
export const WEBVIEW_LLM_CONTEXT_JSON_BYTE_BUDGET = 768 * 1024
export const OFFICIAL_AI_PAYLOAD_TOO_LARGE_CODE = 'official_ai_payload_too_large'

/** Desktop official stays at 4MB; the web-loop V8 path uses the tight cap. */
export function llmContextJsonByteBudget(opts?: {
  nativeShell?: boolean
  nativeLoopAssembled?: boolean
}): number {
  if (opts?.nativeLoopAssembled === true) {
    throw new Error(
      'native loop must assemble messages in ART / org.json; 768KB budget is unreachable',
    )
  }
  if (opts?.nativeShell === true) return WEBVIEW_LLM_CONTEXT_JSON_BYTE_BUDGET
  if (opts?.nativeShell === false) return OFFICIAL_LLM_CONTEXT_JSON_BYTE_BUDGET
  try {
    return isNativeShell()
      ? WEBVIEW_LLM_CONTEXT_JSON_BYTE_BUDGET
      : OFFICIAL_LLM_CONTEXT_JSON_BYTE_BUDGET
  } catch {
    return OFFICIAL_LLM_CONTEXT_JSON_BYTE_BUDGET
  }
}

export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length
}

/** DOM BodyInit/BlobPart want ArrayBuffer, not Uint8Array<ArrayBufferLike>. */
export function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const { buffer, byteOffset, byteLength } = bytes
  if (buffer instanceof ArrayBuffer) {
    if (byteOffset === 0 && byteLength === buffer.byteLength) return buffer
    return buffer.slice(byteOffset, byteOffset + byteLength)
  }
  const copy = new Uint8Array(byteLength)
  copy.set(bytes)
  return copy.buffer
}

export type EncodedOfficialLlmBody = {
  rawJson: string
  rawBytes: number
  wireBytes: number
  payload: ArrayBuffer
  headers: Record<string, string>
}

export async function encodeOfficialLlmBody(
  body: unknown,
): Promise<EncodedOfficialLlmBody> {
  const rawJson = JSON.stringify(body)
  const raw = new TextEncoder().encode(rawJson)
  const rawBytes = raw.byteLength
  try {
    maybeRecordWebviewEncodeHeapSample(rawBytes)
  } catch {
    /* technician sample must not fail encode */
  }
  return {
    rawJson,
    rawBytes,
    wireBytes: rawBytes,
    payload: toArrayBuffer(raw),
    headers: { 'Content-Type': 'application/octet-stream' },
  }
}

export function officialLlmBodyOverLimit(encoded: EncodedOfficialLlmBody): boolean {
  return encoded.wireBytes > OFFICIAL_LLM_HTTP_SAFE_BODY_BYTES
}
