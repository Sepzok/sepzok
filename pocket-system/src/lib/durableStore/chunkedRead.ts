/** Shared by HttpVfs and NativeVfs. stat size is not a stable allocation. */

const DEFAULT_CHUNK = 180_000
const READ_ATTEMPTS = 4

export type ChunkStat = {
  missing?: unknown
  isDir?: unknown
  size?: unknown
}

export type ChunkPart = {
  b64?: unknown
  eof?: unknown
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i)
  return out
}

function fileSize(meta: ChunkStat): number | null {
  if (meta.missing === true || meta.isDir === true) return null
  const size = Number(meta.size ?? 0)
  if (!Number.isFinite(size) || size < 0) return null
  return size
}

/**
 * Read a file that another writer may replace between stat and readChunk.
 * A chunk longer than the stat size is discarded and the whole read retried.
 * A short buffer is never returned: callers treat a failed JSON parse as empty
 * and would persist that empty object.
 */
export async function readChunkedBytes(
  stat: () => Promise<ChunkStat>,
  readChunk: (offset: number, max: number) => Promise<ChunkPart>,
  chunkSize = DEFAULT_CHUNK,
): Promise<Uint8Array | null> {
  for (let attempt = 0; attempt < READ_ATTEMPTS; attempt += 1) {
    const meta = await stat()
    const size = fileSize(meta)
    if (size == null) return null
    if (size === 0) {
      const again = fileSize(await stat())
      if (again === 0) return new Uint8Array(0)
      continue
    }
    const parts: Uint8Array[] = []
    let offset = 0
    let overflow = false
    while (offset < size) {
      const part = await readChunk(offset, Math.min(chunkSize, size - offset))
      const b64 = part.b64 ? String(part.b64) : ''
      const bytes = b64 ? b64ToBytes(b64) : new Uint8Array()
      if (bytes.length === 0) break
      if (offset + bytes.length > size) {
        overflow = true
        break
      }
      parts.push(bytes)
      offset += bytes.length
      if (part.eof === true) break
    }
    if (overflow || offset !== size) continue
    const after = fileSize(await stat())
    if (after !== size) continue
    const out = new Uint8Array(size)
    let at = 0
    for (const part of parts) {
      out.set(part, at)
      at += part.length
    }
    return out
  }
  throw new Error('durable file changed while reading')
}
