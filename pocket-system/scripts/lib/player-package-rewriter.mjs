import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const playerRuntime = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'player-runtime-package.json'), 'utf8'),
)

export const PLACEHOLDER_PACKAGE = 'app.xxxxxxxx.play.x00000000000'
export const LEGACY_ZAOGET_PLACEHOLDER_PACKAGE = 'app.suyzoy.play.x00000000000'
export const LEGACY_PLACEHOLDER_PACKAGE = 'app.pocket.play.x00000000000'
export const GUEST_USER_SEGMENT = 'localusr'
export const USER_SEGMENT_LEN = 8
export const LEGACY_USER_SEGMENT_LEN = 6
export const LABEL_PLACEHOLDER = 'POCKET_PLAYER_LABEL_PLACEHOLDER_XXXXXX'
export const PLACEHOLDER_VERSION_CODE = 0x504c5952
export const PLACEHOLDER_VERSION_NAME = 'POCKET_VER_NAME_'
export const ALERT_FIRE = `${playerRuntime.alarmActionPrefix}.alert.FIRE`
export const REMIND_FIRE = `${playerRuntime.alarmActionPrefix}.remind.FIRE`

export function sha256Hex(seed) {
  return createHash('sha256').update(String(seed), 'utf8').digest('hex')
}

export function placeholderByteLength(token) {
  return utf8Bytes(token).length
}

export function userSegment(userKey, width) {
  const raw = String(userKey || '').trim()
  const full = raw ? `u${sha256Hex(raw).slice(0, USER_SEGMENT_LEN - 1)}` : GUEST_USER_SEGMENT
  return full.slice(0, width)
}

export function packageNameFor(userKeyOrSeed, appSeed, placeholderLen) {
  const currentLen = placeholderByteLength(PLACEHOLDER_PACKAGE)
  const legacyLen = placeholderByteLength(LEGACY_PLACEHOLDER_PACKAGE)
  if (appSeed === undefined && placeholderLen === undefined) {
    return packageNameFor('', userKeyOrSeed, currentLen)
  }
  const len = placeholderLen == null ? currentLen : Number(placeholderLen)
  const userWidth =
    len === currentLen ? USER_SEGMENT_LEN : len === legacyLen ? LEGACY_USER_SEGMENT_LEN : 0
  if (!userWidth) {
    throw new Error('unsupported player placeholder length')
  }
  const user = userSegment(userKeyOrSeed, userWidth)
  const hex = sha256Hex(appSeed).slice(0, 11)
  const name = `app.${user}.play.x${hex}`
  if (placeholderByteLength(name) !== len) {
    throw new Error('player package name length drifted')
  }
  return name
}

export function placeholderLengthIn(data) {
  if (containsPackageToken(data, PLACEHOLDER_PACKAGE)) {
    return placeholderByteLength(PLACEHOLDER_PACKAGE)
  }
  if (
    containsPackageToken(data, LEGACY_ZAOGET_PLACEHOLDER_PACKAGE) ||
    containsPackageToken(data, LEGACY_PLACEHOLDER_PACKAGE)
  ) {
    return placeholderByteLength(LEGACY_PLACEHOLDER_PACKAGE)
  }
  return null
}

function utf8Bytes(text) {
  return Buffer.from(String(text), 'utf8')
}

function utf16leBytes(text) {
  return Buffer.from(String(text), 'utf16le')
}

export function padLabel(name) {
  const raw = String(name || '').trim() || '应用'
  const max = utf8Bytes(LABEL_PLACEHOLDER).length
  let built = ''
  for (const ch of raw) {
    const next = built + ch
    if (utf8Bytes(next).length > max) break
    built = next
  }
  const bytes = utf8Bytes(built)
  if (bytes.length === max) return built
  const padded = Buffer.alloc(max, 0x20)
  bytes.copy(padded)
  return padded.toString('utf8')
}

export function padLabelUtf16(name) {
  const raw = String(name || '').trim() || '应用'
  const max = LABEL_PLACEHOLDER.length
  let built = ''
  for (const ch of raw) {
    if (built.length + 1 > max) break
    built += ch
  }
  return built.padEnd(max, ' ')
}

export function sanitizeVersionName(raw) {
  let out = ''
  for (const ch of String(raw || '').trim()) {
    if (
      (ch >= '0' && ch <= '9') ||
      (ch >= 'A' && ch <= 'Z') ||
      (ch >= 'a' && ch <= 'z') ||
      ch === '.' ||
      ch === '+' ||
      ch === '-' ||
      ch === '_'
    ) {
      out += ch
    }
  }
  return out
}

export function padVersionName(packageVersion) {
  const max = PLACEHOLDER_VERSION_NAME.length
  const base = (sanitizeVersionName(packageVersion) || '1.0.0').slice(0, max)
  if (base.length >= max) return base
  return base.padEnd(max, ' ')
}

export function replaceSameLengthBytes(data, src, dst) {
  if (src.length !== dst.length) {
    throw new Error(`rewrite length mismatch: ${src.length} vs ${dst.length}`)
  }
  if (src.length === 0) return Buffer.from(data)
  const out = Buffer.from(data)
  let i = 0
  while (i <= out.length - src.length) {
    if (out.subarray(i, i + src.length).equals(src)) {
      dst.copy(out, i)
      i += dst.length
    } else {
      i += 1
    }
  }
  return out
}

export function replaceUtf8SameLength(data, from, to) {
  return replaceSameLengthBytes(data, utf8Bytes(from), utf8Bytes(to))
}

export function replaceUtf16LeSameLength(data, from, to) {
  return replaceSameLengthBytes(data, utf16leBytes(from), utf16leBytes(to))
}

export function rewriteVersionName(data, versionName) {
  if (utf8Bytes(versionName).length !== utf8Bytes(PLACEHOLDER_VERSION_NAME).length) {
    throw new Error('versionName must be the same length as the placeholder')
  }
  let next = replaceUtf8SameLength(data, PLACEHOLDER_VERSION_NAME, versionName)
  next = replaceUtf16LeSameLength(next, PLACEHOLDER_VERSION_NAME, versionName)
  return next
}

export function replaceIntLe(data, from, to) {
  const src = leBytes(from)
  const dst = leBytes(to)
  return replaceSameLengthBytes(data, src, dst)
}

function leBytes(value) {
  const out = Buffer.alloc(4)
  out.writeUInt32LE(value >>> 0, 0)
  return out
}

export function playerPackagePlaceholders() {
  return [
    PLACEHOLDER_PACKAGE,
    LEGACY_ZAOGET_PLACEHOLDER_PACKAGE,
    LEGACY_PLACEHOLDER_PACKAGE,
  ]
}

export function indexOfBytes(data, needle) {
  if (!needle.length || needle.length > data.length) return -1
  const hay = Buffer.from(data)
  const find = Buffer.from(needle)
  return hay.indexOf(find)
}

export function containsUtf8(data, needle) {
  return indexOfBytes(data, utf8Bytes(needle)) >= 0
}

export function containsUtf16Le(data, needle) {
  return indexOfBytes(data, utf16leBytes(needle)) >= 0
}

export function containsPackageToken(data, token) {
  return containsUtf8(data, token) || containsUtf16Le(data, token)
}

export function hasPlayerPackagePlaceholder(data) {
  return playerPackagePlaceholders().some((token) => containsPackageToken(data, token))
}

function bytesEqual(data, offset, needle) {
  if (offset < 0 || offset + needle.length > data.length) return false
  return Buffer.from(data).subarray(offset, offset + needle.length).equals(needle)
}

export function replaceUtf8StringPoolEntry(data, from, to) {
  const src = utf8Bytes(from)
  const dst = utf8Bytes(to)
  const out = replaceSameLengthBytes(data, src, dst)
  const oldCharLen = from.length
  const newCharLen = to.length
  if (oldCharLen === newCharLen || oldCharLen > 0x7f || newCharLen > 0x7f) {
    return out
  }
  let i = 0
  while (i <= out.length - dst.length) {
    if (!bytesEqual(out, i, dst)) {
      i += 1
      continue
    }
    const byteLenPos = i - 1
    const charLenPos = i - 2
    if (
      charLenPos >= 0 &&
      out[byteLenPos] === src.length &&
      out[charLenPos] === oldCharLen
    ) {
      out[charLenPos] = newCharLen
    }
    i += dst.length
  }
  return out
}

export function rewritePlayerIdentity(data, packageName, label, rewriteLabel = true) {
  const nameBytes = placeholderByteLength(packageName)
  const currentBytes = placeholderByteLength(PLACEHOLDER_PACKAGE)
  const legacyBytes = placeholderByteLength(LEGACY_PLACEHOLDER_PACKAGE)
  if (placeholderByteLength(LEGACY_ZAOGET_PLACEHOLDER_PACKAGE) !== legacyBytes) {
    throw new Error('legacy player package placeholder length drifted')
  }
  if (nameBytes !== currentBytes && nameBytes !== legacyBytes) {
    throw new Error('package name must be the same length as the placeholder')
  }
  let next = Buffer.from(data)
  if (nameBytes === currentBytes) {
    next = replaceUtf8SameLength(next, PLACEHOLDER_PACKAGE, packageName)
    next = replaceUtf16LeSameLength(next, PLACEHOLDER_PACKAGE, packageName)
  }
  if (nameBytes === legacyBytes) {
    next = replaceUtf8SameLength(next, LEGACY_ZAOGET_PLACEHOLDER_PACKAGE, packageName)
    next = replaceUtf16LeSameLength(next, LEGACY_ZAOGET_PLACEHOLDER_PACKAGE, packageName)
    next = replaceUtf8SameLength(next, LEGACY_PLACEHOLDER_PACKAGE, packageName)
    next = replaceUtf16LeSameLength(next, LEGACY_PLACEHOLDER_PACKAGE, packageName)
  }
  if (!rewriteLabel) return next
  const paddedUtf8 = padLabel(label)
  const paddedUtf16 = padLabelUtf16(label)
  next = replaceUtf8StringPoolEntry(next, LABEL_PLACEHOLDER, paddedUtf8)
  next = replaceUtf16LeSameLength(next, LABEL_PLACEHOLDER, paddedUtf16)
  return next
}

function adler32From(data, start) {
  let a = 1
  let b = 0
  for (let i = start; i < data.length; i++) {
    a = (a + data[i]) % 65521
    b = (b + a) % 65521
  }
  return ((b << 16) | a) >>> 0
}

export function repairDexHeader(data) {
  if (data.length < 32) return Buffer.from(data)
  if (data[0] !== 0x64 || data[1] !== 0x65 || data[2] !== 0x78 || data[3] !== 0x0a) {
    return Buffer.from(data)
  }
  const out = Buffer.from(data)
  const sha1 = createHash('sha1').update(out.subarray(32)).digest()
  sha1.copy(out, 12)
  const sum = adler32From(out, 12)
  out[8] = sum & 0xff
  out[9] = (sum >>> 8) & 0xff
  out[10] = (sum >>> 16) & 0xff
  out[11] = (sum >>> 24) & 0xff
  return out
}

export function countAscii(data, needle) {
  const src = utf8Bytes(needle)
  let n = 0
  let i = 0
  const hay = Buffer.from(data)
  while (i <= hay.length - src.length) {
    if (hay.subarray(i, i + src.length).equals(src)) {
      n += 1
      i += src.length
    } else {
      i += 1
    }
  }
  return n
}

export function protectedActionsUnchanged(before, after) {
  return (
    countAscii(before, ALERT_FIRE) === countAscii(after, ALERT_FIRE) &&
    countAscii(before, REMIND_FIRE) === countAscii(after, REMIND_FIRE)
  )
}
