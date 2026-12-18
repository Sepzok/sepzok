import { SPEECH_PACK_ROWS } from '../speech/ondevice/packs.generated.ts'
import { slotArchAllowsText, slotArchAllowsVision } from './slotArch.ts'
import { isModelSlotType, type ModelSlotType } from './types.ts'

export class ModelSlotInspectError extends Error {
  readonly code: string

  constructor(message: string, code: string) {
    super(message)
    this.name = 'ModelSlotInspectError'
    this.code = code
  }
}

export type InspectedWeight = {
  type: ModelSlotType
  arch: string
  /** True when this buffer is a vision projection, not the main weight. */
  mmproj: boolean
  /** image-text slot still needs a separate projection file. */
  needsMmproj: boolean
}

const GGUF_MAGIC = 0x46554747
const MAX_STRING = 1_000_000
const MAX_META = 4096
const HEADER_CAP = 2 * 1024 * 1024

const V_UINT8 = 0
const V_INT8 = 1
const V_UINT16 = 2
const V_INT16 = 3
const V_UINT32 = 4
const V_INT32 = 5
const V_FLOAT32 = 6
const V_BOOL = 7
const V_STRING = 8
const V_ARRAY = 9
const V_UINT64 = 10
const V_INT64 = 11
const V_FLOAT64 = 12

export function inspectWeightHeader(
  bytes: Uint8Array,
  type: ModelSlotType,
): InspectedWeight {
  if (!isModelSlotType(type)) {
    throw new ModelSlotInspectError('没有这种槽位类型', 'bad_type')
  }
  if (type === 'text-to-text' || type === 'image-text-to-text') {
    return inspectGguf(bytes, type)
  }
  if (type === 'text-to-image') {
    return inspectSafetensors(bytes)
  }
  return inspectSpeechPack(bytes, type)
}

function inspectGguf(bytes: Uint8Array, type: ModelSlotType): InspectedWeight {
  if (bytes.byteLength < 24) {
    throw new ModelSlotInspectError('文件不是这份引擎能读的权重', 'bad_header')
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (view.getUint32(0, true) !== GGUF_MAGIC) {
    throw new ModelSlotInspectError('文件不是这份引擎能读的权重', 'bad_header')
  }
  const version = view.getUint32(4, true)
  if (version < 2 || version > 3) {
    throw new ModelSlotInspectError('文件不是这份引擎能读的权重', 'bad_header')
  }
  let offset = 8
  readU64(view, offset)
  offset += 8
  const nKv = readU64(view, offset)
  offset += 8
  if (nKv > MAX_META) {
    throw new ModelSlotInspectError('文件头异常', 'bad_header')
  }
  let arch = ''
  let vision = false
  const limit = Math.min(bytes.byteLength, HEADER_CAP)
  for (let i = 0; i < nKv; i++) {
    if (offset >= limit) break
    const key = readString(view, offset)
    offset = key.next
    const vtype = view.getUint32(offset, true)
    offset += 4
    if (key.text === 'general.architecture' && vtype === V_STRING) {
      const value = readString(view, offset)
      arch = value.text
      offset = value.next
    } else {
      if (key.text.includes('.vision.') || key.text.includes('vision.block')) {
        vision = true
      }
      offset = skipValue(view, offset, vtype, limit)
    }
    if (arch && vision) break
  }
  if (!slotArchAllowsText(arch)) {
    throw new ModelSlotInspectError('这份引擎还不认识这个权重', 'bad_arch')
  }
  if (type === 'image-text-to-text' && !slotArchAllowsVision(arch)) {
    throw new ModelSlotInspectError('这个文件不能识图', 'need_vision')
  }
  return {
    type,
    arch,
    mmproj: false,
    needsMmproj: type === 'image-text-to-text' && !vision,
  }
}

export function inspectMmprojHeader(bytes: Uint8Array): void {
  if (bytes.byteLength < 24) {
    throw new ModelSlotInspectError('视觉投影不是这份引擎能读的文件', 'bad_header')
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (view.getUint32(0, true) !== GGUF_MAGIC) {
    throw new ModelSlotInspectError('视觉投影不是这份引擎能读的文件', 'bad_header')
  }
}

function inspectSafetensors(bytes: Uint8Array): InspectedWeight {
  if (bytes.byteLength < 8) {
    throw new ModelSlotInspectError('文件不是这份引擎能读的权重', 'bad_header')
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const headerLen = readU64(view, 0)
  if (headerLen <= 0 || headerLen > 8 * 1024 * 1024) {
    throw new ModelSlotInspectError('文件头异常', 'bad_header')
  }
  if (8 + headerLen > bytes.byteLength) {
    throw new ModelSlotInspectError('文件头不完整', 'bad_header')
  }
  const jsonText = new TextDecoder().decode(bytes.subarray(8, 8 + headerLen))
  let parsed: unknown
  try {
    parsed = JSON.parse(jsonText)
  } catch {
    throw new ModelSlotInspectError('文件不是这份引擎能读的权重', 'bad_header')
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ModelSlotInspectError('文件不是这份引擎能读的权重', 'bad_header')
  }
  const keys = Object.keys(parsed as object).filter((key) => key !== '__metadata__')
  if (!keys.length) {
    throw new ModelSlotInspectError('文件不是这份引擎能读的权重', 'bad_header')
  }
  return { type: 'text-to-image', arch: '', mmproj: false, needsMmproj: false }
}

function speechTokenFileNames(): string[] {
  const names: string[] = []
  for (const row of SPEECH_PACK_ROWS) {
    for (const file of row.nativeFiles) {
      if (file.role !== 'tokens') continue
      for (const name of file.names) {
        if (!names.includes(name)) names.push(name)
      }
    }
  }
  return names
}

function inspectSpeechPack(bytes: Uint8Array, type: ModelSlotType): InspectedWeight {
  const zip = bytes.byteLength >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b
  const window = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.byteLength, 262144)))
  const names = speechTokenFileNames()
  if (!zip || names.length === 0 || !names.some((name) => window.includes(name))) {
    throw new ModelSlotInspectError('听写和朗读要带词表的压缩包', 'pack_layout')
  }
  return { type, arch: '', mmproj: false, needsMmproj: false }
}

function readU64(view: DataView, offset: number): number {
  const lo = view.getUint32(offset, true)
  const hi = view.getUint32(offset + 4, true)
  return hi * 0x100000000 + lo
}

function readString(view: DataView, offset: number): { text: string; next: number } {
  const len = readU64(view, offset)
  if (len > MAX_STRING || offset + 8 + len > view.byteLength) {
    throw new ModelSlotInspectError('文件头异常', 'bad_header')
  }
  const text = new TextDecoder().decode(
    new Uint8Array(view.buffer, view.byteOffset + offset + 8, len),
  )
  return { text, next: offset + 8 + len }
}

function skipValue(view: DataView, offset: number, vtype: number, limit: number): number {
  if (offset > limit) {
    throw new ModelSlotInspectError('文件头不完整', 'bad_header')
  }
  switch (vtype) {
    case V_UINT8:
    case V_INT8:
    case V_BOOL:
      return offset + 1
    case V_UINT16:
    case V_INT16:
      return offset + 2
    case V_UINT32:
    case V_INT32:
    case V_FLOAT32:
      return offset + 4
    case V_UINT64:
    case V_INT64:
    case V_FLOAT64:
      return offset + 8
    case V_STRING:
      return readString(view, offset).next
    case V_ARRAY: {
      const elem = view.getUint32(offset, true)
      const count = readU64(view, offset + 4)
      let cursor = offset + 12
      if (count > 1_000_000) {
        throw new ModelSlotInspectError('文件头异常', 'bad_header')
      }
      for (let i = 0; i < count; i++) {
        if (cursor >= limit) return cursor
        cursor = skipValue(view, cursor, elem, limit)
      }
      return cursor
    }
    default:
      throw new ModelSlotInspectError('文件头异常', 'bad_header')
  }
}
