/** Shared base64 / UTF-8 / digest helpers. Prefer this over local copies. */

/** Chunked encode — a per-byte `+=` or a giant spread on multi-MB packs OOMs WebView. */
export function bytesToBase64(bytes: Uint8Array): string {
  const chunk = 0x8000
  const parts: string[] = []
  for (let i = 0; i < bytes.length; i += chunk) {
    const end = Math.min(i + chunk, bytes.length)
    const chars = new Array<string>(end - i)
    for (let j = i; j < end; j++) chars[j - i] = String.fromCharCode(bytes[j]!)
    parts.push(chars.join(''))
  }
  return btoa(parts.join(''))
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes
}

export function bytesToArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const out = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(out).set(bytes)
  return out
}

/** UTF-8 byte length of a string (not JS string length). */
export function utf8Length(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).byteLength
  }
  let n = 0
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    if (c < 0x80) n += 1
    else if (c < 0x800) n += 2
    else if (c >= 0xd800 && c <= 0xdbff) {
      n += 4
      i += 1
    } else n += 3
  }
  return n
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  // WebCrypto snapshots the input. Preserve subarray bounds without another full copy.
  const input = bytes.buffer instanceof ArrayBuffer
    ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    : bytesToArrayBuffer(bytes)
  const digest = await crypto.subtle.digest('SHA-256', input)
  const view = new Uint8Array(digest)
  let hex = ''
  for (let i = 0; i < view.length; i++) {
    hex += view[i]!.toString(16).padStart(2, '0')
  }
  return hex
}

export async function sha256HexText(text: string): Promise<string> {
  return sha256Hex(new TextEncoder().encode(text))
}
