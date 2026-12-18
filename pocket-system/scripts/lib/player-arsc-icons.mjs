const RES_STRING_POOL = 0x0001
const RES_TABLE = 0x0002
const RES_TABLE_PACKAGE = 0x0200
const RES_TABLE_TYPE = 0x0201
const UTF8_FLAG = 1 << 8
const FLAG_SPARSE = 0x01
const FLAG_OFFSET16 = 0x02
const FLAG_COMPLEX = 0x0001
const TYPE_STRING = 0x03
const LAUNCHER_KEYS = new Set([
  'ic_launcher',
  'ic_launcher_round',
  'ic_launcher_foreground',
])

function u8(data, offset) {
  return data[offset]
}

function u16(data, offset) {
  return data[offset] | (data[offset + 1] << 8)
}

function u32(data, offset) {
  return (
    data[offset] |
    (data[offset + 1] << 8) |
    (data[offset + 2] << 16) |
    (data[offset + 3] << 24)
  )
}

function readUtf8Length(data, pos) {
  if (pos < 0 || pos >= data.length) return null
  const first = data[pos]
  if (first & 0x80) {
    if (pos + 1 >= data.length) return null
    return { value: ((first & 0x7f) << 8) | data[pos + 1], next: pos + 2 }
  }
  return { value: first, next: pos + 1 }
}

function readUtf8(data, start) {
  const chars = readUtf8Length(data, start)
  if (!chars) return null
  const bytes = readUtf8Length(data, chars.next)
  if (!bytes) return null
  if (bytes.next < 0 || bytes.value < 0 || bytes.next + bytes.value > data.length) {
    return null
  }
  return Buffer.from(data.subarray(bytes.next, bytes.next + bytes.value)).toString('utf8')
}

function readUtf16(data, start) {
  if (start + 2 > data.length) return null
  let n = u16(data, start)
  let p = start + 2
  if (n & 0x8000) {
    if (p + 2 > data.length) return null
    n = ((n & 0x7fff) << 16) | u16(data, p)
    p += 2
  }
  if (n < 0 || p + n * 2 > data.length) return null
  return Buffer.from(data.subarray(p, p + n * 2)).toString('utf16le')
}

function readStringPool(data, offset) {
  if (offset < 0 || offset + 28 > data.length) return null
  if (u16(data, offset) !== RES_STRING_POOL) return null
  const size = u32(data, offset + 4)
  const stringCount = u32(data, offset + 8)
  const flags = u32(data, offset + 16)
  const stringsStart = u32(data, offset + 20)
  if (stringCount < 0 || stringCount > 200_000) return null
  if (size < 28 || offset + size > data.length) return null
  if (stringsStart < 28 + stringCount * 4) return null
  const utf8 = (flags & UTF8_FLAG) !== 0
  const out = []
  for (let i = 0; i < stringCount; i++) {
    const rel = u32(data, offset + 28 + i * 4)
    const at = offset + stringsStart + rel
    const text = utf8 ? readUtf8(data, at) : readUtf16(data, at)
    if (text == null) return null
    out.push(text)
  }
  return out
}

function readEntry(data, entryPos, global, keyPool, out) {
  if (entryPos < 0 || entryPos + 8 > data.length) return
  const entrySize = u16(data, entryPos)
  const entryFlags = u16(data, entryPos + 2)
  const key = u32(data, entryPos + 4)
  if (key < 0 || key >= keyPool.length) return
  if (!LAUNCHER_KEYS.has(keyPool[key])) return
  if ((entryFlags & FLAG_COMPLEX) !== 0) return
  const valuePos = entryPos + entrySize
  if (valuePos + 8 > data.length) return
  if (u8(data, valuePos + 3) !== TYPE_STRING) return
  const index = u32(data, valuePos + 4)
  if (index < 0 || index >= global.length) return
  const path = global[index].trim()
  if (path.startsWith('res/') && path.endsWith('.png') && !path.endsWith('.9.png')) {
    out.add(path)
  }
}

function collectType(data, offset, mipmapTypeId, global, keyPool, out) {
  if (u8(data, offset + 8) !== mipmapTypeId) return
  const flags = u8(data, offset + 9)
  const entryCount = u32(data, offset + 12)
  const entriesStart = u32(data, offset + 16)
  const headerSize = u16(data, offset + 2)
  const chunkSize = u32(data, offset + 4)
  if (entryCount < 0 || entryCount > 4096) return
  if (headerSize < 20 || entriesStart < headerSize || offset + chunkSize > data.length) {
    return
  }
  if ((flags & FLAG_SPARSE) !== 0) {
    if (headerSize + entryCount * 4 > chunkSize) return
    for (let i = 0; i < entryCount; i++) {
      const eoff = u16(data, offset + headerSize + i * 4 + 2) * 4
      readEntry(data, offset + entriesStart + eoff, global, keyPool, out)
    }
    return
  }
  const offsetWidth = (flags & FLAG_OFFSET16) !== 0 ? 2 : 4
  if (headerSize + entryCount * offsetWidth > chunkSize) return
  for (let i = 0; i < entryCount; i++) {
    const eoff =
      offsetWidth === 2
        ? u16(data, offset + headerSize + i * 2)
        : u32(data, offset + headerSize + i * 4)
    if (eoff === 0 || eoff === -1 || eoff === 0xffff) continue
    readEntry(data, offset + entriesStart + eoff, global, keyPool, out)
  }
}

function collectPackage(data, pkgOffset, global, out) {
  const headerSize = u16(data, pkgOffset + 2)
  const pkgSize = u32(data, pkgOffset + 4)
  if (headerSize < 288 || pkgSize < headerSize) return
  const typePool = readStringPool(data, pkgOffset + u32(data, pkgOffset + 268))
  const keyPool = readStringPool(data, pkgOffset + u32(data, pkgOffset + 276))
  if (!typePool || !keyPool) return
  const mipmapTypeId = typePool.indexOf('mipmap') + 1
  if (mipmapTypeId <= 0) return
  let inner = pkgOffset + headerSize
  const end = pkgOffset + pkgSize
  while (inner + 8 <= end) {
    const type = u16(data, inner)
    const size = u32(data, inner + 4)
    if (size < 8 || inner + size > end) break
    if (type === RES_TABLE_TYPE) {
      collectType(data, inner, mipmapTypeId, global, keyPool, out)
    }
    inner += size
  }
}

export function arscLauncherZipPaths(arsc) {
  if (!arsc || arsc.length < 12) return new Set()
  const data = Buffer.from(arsc)
  if (u16(data, 0) !== RES_TABLE) return new Set()
  const tableSize = u32(data, 4)
  if (tableSize <= 0 || tableSize > data.length) return new Set()
  const out = new Set()
  let offset = u16(data, 2)
  let global = null
  while (offset + 8 <= tableSize) {
    const type = u16(data, offset)
    const size = u32(data, offset + 4)
    if (size < 8 || offset + size > tableSize) break
    if (type === RES_STRING_POOL) {
      if (!global) {
        global = readStringPool(data, offset)
        if (!global) return new Set()
      }
    } else if (type === RES_TABLE_PACKAGE) {
      if (!global) return new Set()
      collectPackage(data, offset, global, out)
    }
    offset += size
  }
  return out
}

export function isLauncherPng(fileName) {
  return (
    fileName === 'ic_launcher.png' ||
    fileName === 'ic_launcher_round.png' ||
    fileName === 'ic_launcher_foreground.png'
  )
}

export function launcherSizeForZipPath(nameOnZip) {
  const file = nameOnZip.slice(nameOnZip.lastIndexOf('/') + 1)
  if (!isLauncherPng(file)) return null
  if (nameOnZip.includes('mipmap-mdpi')) return 48
  if (
    nameOnZip.includes('mipmap-xhdpi') &&
    !nameOnZip.includes('xxhdpi') &&
    !nameOnZip.includes('xxxhdpi')
  ) {
    return 96
  }
  if (nameOnZip.includes('mipmap-hdpi')) return 72
  if (nameOnZip.includes('mipmap-xxhdpi') && !nameOnZip.includes('xxxhdpi')) return 144
  if (nameOnZip.includes('mipmap-xxxhdpi')) return 192
  return 96
}

export function pngPixelSize(png) {
  if (!png || png.length < 24) return null
  if (png[0] !== 0x89 || png[1] !== 0x50 || png[2] !== 0x4e || png[3] !== 0x47) {
    return null
  }
  const width = png.readUInt32BE(16)
  const height = png.readUInt32BE(20)
  if (width <= 0 || width !== height || width > 1024) return null
  return width
}

export function launcherSizeForEntry(nameOnZip, existingPng, arscPaths) {
  const named = launcherSizeForZipPath(nameOnZip)
  if (named != null) return named
  if (!arscPaths.has(nameOnZip)) return null
  return pngPixelSize(existingPng)
}
