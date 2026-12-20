import { AsyncGunzip, AsyncGzip } from 'fflate'

// WebView can stall on CompressionStream. Feed fflate's worker one transfer at
// a time. Its push() takes ownership of the buffer, including on decompression.
function pump(
  worker: AsyncGzip | AsyncGunzip,
  next: () => { bytes: Uint8Array; final: boolean },
  consume: (chunk: Uint8Array, final: boolean) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    let done = false
    function fail(error: unknown) {
      done = true
      worker.terminate()
      reject(error)
    }
    function push() {
      if (done) return
      try {
        const { bytes, final } = next()
        done = final
        worker.push(bytes, final)
      } catch (error) { fail(error) }
    }
    worker.ondata = (error, bytes, final) => {
      if (error) return fail(error)
      try {
        consume(bytes, final)
        if (final) resolve()
      } catch (cause) { fail(cause) }
    }
    worker.ondrain = push
    push()
  })
}

// Keep JSON.stringify responsible for escaping and scalar values. Only walk
// the plain containers on the path to apps[].appDb.blobs so one large app
// cannot force all attachments into a single (often UTF-16) JSON string.
type Container = 'root' | 'entry' | 'database' | 'blobs'
export function* backupJson(value: object, level: Container = 'root'): Generator<string> {
  yield '{'
  let comma = ''
  for (const [key, child] of Object.entries(value)) {
    const prefix = comma + JSON.stringify(key) + ':'
    if (level === 'root' && key === 'apps' && Array.isArray(child)) {
      yield prefix + '['
      for (let i = 0; i < child.length; i++) {
        if (i) yield ','
        const app = child[i]
        if (app && typeof app === 'object' && !Array.isArray(app)) yield* backupJson(app, 'entry')
        else yield JSON.stringify(app) ?? 'null'
      }
      yield ']'
    } else if (child && typeof child === 'object' && !Array.isArray(child) &&
      ((level === 'entry' && key === 'appDb') || (level === 'database' && key === 'blobs'))) {
      yield prefix
      yield* backupJson(child, level === 'entry' ? 'database' : 'blobs')
    } else {
      const json = JSON.stringify(child)
      if (json === undefined) continue
      yield prefix + json
    }
    comma = ','
  }
  yield '}'
}

function* blocks(input: Iterable<string>) {
  const limit = 256 * 1024
  let text = ''
  for (const piece of input) {
    text += piece
    while (text.length > limit) {
      const end = (text.charCodeAt(limit - 1) & 0xfc00) === 0xd800 ? limit - 1 : limit
      yield text.slice(0, end)
      text = text.slice(end)
    }
  }
  return text
}

export async function compressBackupText(input: Iterable<string>, checkSize: (bytes: number) => void) {
  const encoder = new TextEncoder()
  const chunks: Uint8Array[] = []
  const source = blocks(input)
  let expanded = 0
  let size = 0
  await pump(new AsyncGzip(), () => {
    const { value, done } = source.next()
    const bytes = encoder.encode(value)
    expanded += bytes.length
    checkSize(expanded)
    return { bytes, final: !!done }
  }, chunk => {
    chunks.push(chunk)
    size += chunk.length
  })
  const result = new Uint8Array(size)
  let position = 0
  for (const chunk of chunks) {
    result.set(chunk, position)
    position += chunk.length
  }
  return result
}

// fflate's streaming reader may finish at the end of DEFLATE without
// validating the single gzip member's trailer. Check it before exposing JSON.
const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0)
  return value
})

export function crc32(bytes: Uint8Array, previous = 0) {
  let checksum = ~previous
  for (let i = 0; i < bytes.length; i++)
    checksum = (checksum >>> 8) ^ crcTable[(checksum ^ bytes[i]!) & 255]!
  return ~checksum >>> 0
}

export async function decompressBackupText(input: Uint8Array): Promise<string> {
  if (input.byteLength < 18) throw Error('备份文件不完整')
  const trailer = new DataView(input.buffer, input.byteOffset + input.byteLength - 8, 8)
  let checksum = 0
  let size = 0
  const decoder = new TextDecoder()
  const parts: string[] = []
  let offset = 0
  await pump(new AsyncGunzip(), () => {
    // A small compressed block can expand to several MiB.
    const bytes = new Uint8Array(input.subarray(offset, offset + 8192))
    offset += bytes.length
    return { bytes, final: offset === input.length }
  }, (bytes, final) => {
    size += bytes.length
    checksum = crc32(bytes, checksum)
    parts.push(decoder.decode(bytes, { stream: !final }))
  })
  if ((size >>> 0) !== trailer.getUint32(4, true) || checksum !== trailer.getUint32(0, true))
    throw Error('备份文件不完整')
  return parts.join('')
}
