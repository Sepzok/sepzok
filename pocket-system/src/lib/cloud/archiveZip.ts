import { Zip, ZipPassThrough } from 'fflate'

export type WriteBytes = (bytes: Uint8Array) => Promise<void>
export type PutEntry = (name: string, bytes: Uint8Array) => Promise<void>

export function invalidArchive(): never {
  throw Error('备份文件不完整')
}

// Only one STORE entry is queued at a time. The public-file bridge must
// acknowledge all its chunks before we read the next object from the VFS.
export async function writeZip(write: WriteBytes, produce: (put: PutEntry) => Promise<void>) {
  const queue: Uint8Array[] = []
  let ended = false
  let total = 0
  const seen = new Set<string>()
  const zip = new Zip((err, bytes, final) => {
    if (err) throw err
    total += bytes.length
    if (total >= 0xffffffff) throw Error('备份过大，请分批导出')
    queue.push(bytes)
    ended = final
  })
  async function drain() {
    for (const chunk of queue) await write(chunk)
    queue.length = 0
  }
  try {
    await produce(async (name, bytes) => {
      if (seen.has(name)) invalidArchive()
      if (seen.size >= 65534) throw Error('备份过大，请分批导出')
      seen.add(name)
      const file = new ZipPassThrough(name)
      zip.add(file)
      file.push(bytes, true)
      await drain()
    })
    zip.end()
    if (!ended) invalidArchive()
    await drain()
  } finally {
    zip.terminate()
  }
}

async function view(blob: Blob, start: number, length: number) {
  if (start < 0 || start + length > blob.size) invalidArchive()
  return new DataView(await blob.slice(start, start + length).arrayBuffer())
}

function text(data: DataView, start: number, length: number) {
  return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(data.buffer, start, length))
}

// Both legacy zipSync(level:0) and the new streaming writer emit single-disk
// ZIP32 archives without a comment. Never extract paths to the filesystem.
export async function indexZip(blob: Blob) {
  const end = await view(blob, blob.size - 22, 22)
  const count = end.getUint16(10, true)
  const offset = end.getUint32(16, true)
  const size = end.getUint32(12, true)
  if (end.getUint32(0, true) !== 0x06054b50 || end.getUint32(4, true) ||
      end.getUint16(8, true) !== count || end.getUint16(20, true) ||
      offset + size !== blob.size - 22 || !count || size > count * 512) invalidArchive()
  const dir = await view(blob, offset, size)
  const entries = new Map<string, { start: number; size: number; crc: number; flags: number }>()
  let pos = 0
  let next = 0
  for (let i = 0; i < count; i++) {
    if (pos + 46 > size || dir.getUint32(pos, true) !== 0x02014b50) invalidArchive()
    const flags = dir.getUint16(pos + 8, true)
    const length = dir.getUint32(pos + 20, true)
    const n = dir.getUint16(pos + 28, true)
    const start = dir.getUint32(pos + 42, true)
    if ((flags & ~0x808) || dir.getUint16(pos + 10, true) || dir.getUint32(pos + 24, true) !== length ||
        start !== next || !n || pos + 46 + n > size || dir.getUint16(pos + 34, true)) invalidArchive()
    const name = text(dir, pos + 46, n)
    if (entries.has(name) || !/^[a-zA-Z0-9_./-]+$/.test(name)) invalidArchive()
    entries.set(name, { start, size: length, crc: dir.getUint32(pos + 16, true), flags })
    next = start + 30 + n + length + (flags & 8 ? 16 : 0)
    pos += 46 + n + dir.getUint16(pos + 30, true) + dir.getUint16(pos + 32, true)
  }
  if (pos !== size || next !== offset) invalidArchive()
  return {
    entries,
    async slice(name: string) {
      const entry = entries.get(name)
      if (!entry) invalidArchive()
      const { start, size, flags, crc } = entry
      const header = await view(blob, start, 30 + name.length)
      if (header.getUint32(0, true) !== 0x04034b50 || header.getUint16(6, true) !== flags ||
          header.getUint16(8, true) || header.getUint32(26, true) !== name.length ||
          text(header, 30, name.length) !== name) invalidArchive()
      const begin = start + header.byteLength
      const meta = flags & 8 ? await view(blob, begin + size, 16) : header
      const p = flags & 8 ? 4 : 14
      if ((flags & 8 && meta.getUint32(0, true) !== 0x08074b50) ||
          meta.getUint32(p, true) !== crc || meta.getUint32(p + 4, true) !== size ||
          meta.getUint32(p + 8, true) !== size) invalidArchive()
      return blob.slice(begin, begin + size)
    },
  }
}
