import {
  engineForSlotType,
  isModelSlotType,
  type ModelSlotPublic,
  type ModelSlotRecord,
  type ModelSlotType,
} from './types.ts'

const STORAGE_KEY = 'sepzok.modelSlots.v1'
const NAME_MAX = 40
const PROMPT_MAX = 2000

export class ModelSlotStoreError extends Error {
  readonly code: string

  constructor(message: string, code: string) {
    super(message)
    this.name = 'ModelSlotStoreError'
    this.code = code
  }
}

type Persisted = {
  slots: ModelSlotRecord[]
  currentByType: Partial<Record<ModelSlotType, string>>
}

const residentByEngine = new Map<string, string>()
let memoryState: Persisted | null = null

function emptyState(): Persisted {
  return { slots: [], currentByType: {} }
}

function readState(): Persisted {
  if (typeof localStorage === 'undefined') {
    if (!memoryState) return emptyState()
    return {
      slots: memoryState.slots.slice(),
      currentByType: { ...memoryState.currentByType },
    }
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return emptyState()
    const parsed = JSON.parse(raw) as Persisted
    if (!parsed || !Array.isArray(parsed.slots)) return emptyState()
    return {
      slots: parsed.slots.filter(isRecord),
      currentByType: parsed.currentByType || {},
    }
  } catch {
    return emptyState()
  }
}

function writeState(state: Persisted): void {
  if (typeof localStorage === 'undefined') {
    memoryState = {
      slots: state.slots.slice(),
      currentByType: { ...state.currentByType },
    }
    return
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}

function isRecord(value: unknown): value is ModelSlotRecord {
  if (!value || typeof value !== 'object') return false
  const row = value as ModelSlotRecord
  return (
    typeof row.id === 'string' &&
    row.id.startsWith('user-slot-') &&
    typeof row.name === 'string' &&
    isModelSlotType(row.type)
  )
}

export function normalizeSlotName(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) throw new ModelSlotStoreError('请写槽位名称', 'bad_name')
  if (trimmed.length > NAME_MAX) {
    throw new ModelSlotStoreError('槽位名称过长', 'bad_name')
  }
  return trimmed
}

export function normalizeSlotPrompt(prompt: string | undefined): string {
  const text = (prompt || '').trim()
  if (text.length > PROMPT_MAX) {
    throw new ModelSlotStoreError('固定提示过长', 'bad_prompt')
  }
  return text
}

export function createSlotId(): string {
  const bytes = new Uint8Array(6)
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256)
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `user-slot-${hex}`
}

export function listModelSlots(): ModelSlotRecord[] {
  return readState().slots.slice()
}

export function listPublicModelSlots(): ModelSlotPublic[] {
  const state = readState()
  return state.slots.map((slot) => ({
    id: slot.id,
    name: slot.name,
    type: slot.type,
    current: state.currentByType[slot.type] === slot.id,
  }))
}

export function getModelSlot(id: string): ModelSlotRecord | null {
  return readState().slots.find((slot) => slot.id === id) ?? null
}

export function upsertModelSlot(record: ModelSlotRecord, makeCurrent = true): ModelSlotRecord {
  const state = readState()
  const next = state.slots.filter((slot) => slot.id !== record.id)
  next.push(record)
  if (makeCurrent) state.currentByType[record.type] = record.id
  state.slots = next
  writeState(state)
  return record
}

export function setCurrentModelSlot(id: string): ModelSlotRecord {
  const state = readState()
  const slot = state.slots.find((row) => row.id === id)
  if (!slot) throw new ModelSlotStoreError('没有这个槽位', 'missing_slot')
  state.currentByType[slot.type] = slot.id
  writeState(state)
  return slot
}

export function removeModelSlot(id: string): void {
  const state = readState()
  const slot = state.slots.find((row) => row.id === id)
  state.slots = state.slots.filter((row) => row.id !== id)
  if (slot && state.currentByType[slot.type] === id) {
    const fallback = state.slots.find((row) => row.type === slot.type)
    if (fallback) state.currentByType[slot.type] = fallback.id
    else delete state.currentByType[slot.type]
  }
  writeState(state)
  if (slot) {
    const engine = engineForSlotType(slot.type)
    if (residentByEngine.get(engine) === id) residentByEngine.delete(engine)
  }
}

export function currentModelSlot(type: ModelSlotType): ModelSlotRecord | null {
  const state = readState()
  const id = state.currentByType[type]
  if (!id) return null
  return state.slots.find((slot) => slot.id === id) ?? null
}

export function residentSlotId(engine: string): string {
  return residentByEngine.get(engine) || ''
}

export function noteResidentSlot(engine: string, slotId: string): void {
  if (!slotId) residentByEngine.delete(engine)
  else residentByEngine.set(engine, slotId)
}

export function resetModelSlotsForTests(): void {
  residentByEngine.clear()
  memoryState = null
  if (typeof localStorage !== 'undefined') localStorage.removeItem(STORAGE_KEY)
}
