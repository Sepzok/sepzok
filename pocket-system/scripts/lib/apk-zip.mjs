import { inflateRawSync, deflateRawSync } from 'node:zlib'

const LOCAL_SIG = 0x04034b50
const CENTRAL_SIG = 0x02014b50
const EOCD_SIG = 0x06054b50
export const ZIP_STORED = 0
export const ZIP_DEFLATED = 8

function u16(buf, off) {
  return buf.readUInt16LE(off)
}

function u32(buf, off) {
  return buf.readUInt32LE(off)
}

export function readZipEntries(buffer) {
  const data = Buffer.from(buffer)
  const entries = []
  let offset = 0
  while (offset + 30 <= data.length) {
    const sig = u32(data, offset)
    if (sig === CENTRAL_SIG || sig === EOCD_SIG) break
    if (sig !== LOCAL_SIG) break
    const method = u16(data, offset + 8)
    const crc = u32(data, offset + 14)
    const compressedSize = u32(data, offset + 18)
    const uncompressedSize = u32(data, offset + 22)
    const nameLen = u16(data, offset + 26)
    const extraLen = u16(data, offset + 28)
    const nameStart = offset + 30
    const name = data.subarray(nameStart, nameStart + nameLen).toString('utf8')
    const payloadStart = nameStart + nameLen + extraLen
    const payloadEnd = payloadStart + compressedSize
    if (payloadEnd > data.length) break
    const compressed = data.subarray(payloadStart, payloadEnd)
    let raw
    if (method === ZIP_STORED) {
      raw = Buffer.from(compressed)
    } else if (method === ZIP_DEFLATED) {
      raw = inflateRawSync(compressed)
    } else {
      throw new Error(`unsupported zip method ${method} for ${name}`)
    }
    entries.push({
      name,
      method,
      crc,
      data: raw,
      uncompressedSize,
    })
    offset = payloadEnd
  }
  return entries
}

function crc32(buf) {
  let crc = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i]
    for (let j = 0; j < 8; j++) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

function encodeName(name) {
  return Buffer.from(name, 'utf8')
}

export function writeZipEntries(entries) {
  const locals = []
  const centrals = []
  let offset = 0
  for (const entry of entries) {
    const name = encodeName(entry.name)
    const raw = Buffer.from(entry.data)
    const method = entry.method === ZIP_STORED ? ZIP_STORED : ZIP_DEFLATED
    const compressed = method === ZIP_STORED ? raw : deflateRawSync(raw)
    const crc = crc32(raw)
    const local = Buffer.alloc(30 + name.length)
    local.writeUInt32LE(LOCAL_SIG, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0, 6)
    local.writeUInt16LE(method, 8)
    local.writeUInt16LE(0, 10)
    local.writeUInt16LE(0, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(compressed.length, 18)
    local.writeUInt32LE(raw.length, 22)
    local.writeUInt16LE(name.length, 26)
    local.writeUInt16LE(0, 28)
    name.copy(local, 30)
    locals.push(Buffer.concat([local, compressed]))
    const central = Buffer.alloc(46 + name.length)
    central.writeUInt32LE(CENTRAL_SIG, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0, 8)
    central.writeUInt16LE(method, 10)
    central.writeUInt16LE(0, 12)
    central.writeUInt16LE(0, 14)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(compressed.length, 20)
    central.writeUInt32LE(raw.length, 24)
    central.writeUInt16LE(name.length, 28)
    central.writeUInt16LE(0, 30)
    central.writeUInt16LE(0, 32)
    central.writeUInt16LE(0, 34)
    central.writeUInt16LE(0, 36)
    central.writeUInt32LE(0, 38)
    central.writeUInt32LE(offset, 42)
    name.copy(central, 46)
    centrals.push(central)
    offset += local.length + compressed.length
  }
  const centralBuf = Buffer.concat(centrals)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(EOCD_SIG, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(centralBuf.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)
  return Buffer.concat([...locals, centralBuf, eocd])
}
