import Bunzip from 'seek-bzip'
import type { SpeechFileMap } from './packLayout.ts'

function readOctal(bytes: Uint8Array, start: number, len: number): number {
  let text = ''
  for (let i = 0; i < len; i++) {
    const c = bytes[start + i]
    if (!c || c === 0 || c === 32) continue
    text += String.fromCharCode(c)
  }
  const n = Number.parseInt(text.trim(), 8)
  return Number.isFinite(n) ? n : 0
}

function readCString(bytes: Uint8Array, start: number, len: number): string {
  let end = start
  const last = start + len
  while (end < last && bytes[end]) end += 1
  return new TextDecoder().decode(bytes.subarray(start, end))
}

function decodeBz2(input: Uint8Array): Uint8Array {
  const decoded = Bunzip.decode(input)
  if (!decoded) throw new Error('bzip2 解压失败')
  return decoded instanceof Uint8Array ? decoded : new Uint8Array(decoded)
}

/** Unpack a ustar / gnu tar.bz2 into path → bytes. Skips directories. */
export function extractTarBz2(archive: Uint8Array): SpeechFileMap {
  const tar = decodeBz2(archive)
  const out: SpeechFileMap = {}
  let offset = 0
  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512)
    const name = readCString(header, 0, 100)
    if (!name) break
    const size = readOctal(header, 124, 12)
    const type = header[156]
    offset += 512
    const prefix = readCString(header, 345, 155)
    const path = prefix ? `${prefix}/${name}` : name
    if (type === 0 || type === 48) {
      out[path.replace(/^\.\//, '')] = tar.slice(offset, offset + size)
    }
    offset += Math.ceil(size / 512) * 512
  }
  return out
}

export { sha256Hex } from '../../../../src/lib/bytes.ts'
