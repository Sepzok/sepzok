import assert from 'node:assert/strict'
import { describe, it, beforeEach } from 'node:test'
import { inspectWeightHeader } from './inspect.ts'
import {
  registerSlotArchitectures,
  resetSlotArchitecturesForTests,
} from './slotArch.ts'
import { assertSlotInput, assertSlotReady } from './invoke.ts'
import { invokeGrantedModelSlot, listGrantedModelSlots } from './host.ts'
import {
  createSlotId,
  resetModelSlotsForTests,
  upsertModelSlot,
} from './store.ts'
import type { ModelSlotRecord } from './types.ts'

function ggufWithArch(arch: string): Uint8Array {
  const key = 'general.architecture'
  const keyBytes = new TextEncoder().encode(key)
  const archBytes = new TextEncoder().encode(arch)
  const size = 24 + 8 + keyBytes.length + 4 + 8 + archBytes.length
  const bytes = new Uint8Array(size)
  const view = new DataView(bytes.buffer)
  view.setUint32(0, 0x46554747, true)
  view.setUint32(4, 3, true)
  view.setUint32(8, 0, true)
  view.setUint32(16, 1, true)
  let offset = 24
  view.setUint32(offset, keyBytes.length, true)
  offset += 8
  bytes.set(keyBytes, offset)
  offset += keyBytes.length
  view.setUint32(offset, 8, true)
  offset += 4
  view.setUint32(offset, archBytes.length, true)
  offset += 8
  bytes.set(archBytes, offset)
  return bytes
}

function slot(partial: Partial<ModelSlotRecord> = {}): ModelSlotRecord {
  return {
    id: partial.id || createSlotId(),
    name: partial.name || '润色',
    type: partial.type || 'text-to-text',
    prompt: partial.prompt || '',
    arch: partial.arch || 'qwen2',
    bytes: partial.bytes || 10,
    fileName: partial.fileName || 'weight.gguf',
    mmproj: partial.mmproj ?? false,
    createdAt: partial.createdAt || '2026-01-01T00:00:00.000Z',
  }
}

describe('model slots', () => {
  beforeEach(() => {
    resetModelSlotsForTests()
    resetSlotArchitecturesForTests()
  })

  it('rejects a GGUF architecture until a chat engine registers it', () => {
    assert.throws(
      () => inspectWeightHeader(ggufWithArch('qwen2'), 'text-to-text'),
      /还不认识/,
    )
    registerSlotArchitectures({ text: ['qwen2', 'qwen35'], vision: ['qwen35'] })
    const ok = inspectWeightHeader(ggufWithArch('qwen2'), 'text-to-text')
    assert.equal(ok.arch, 'qwen2')
    assert.throws(
      () => inspectWeightHeader(ggufWithArch('unknown'), 'text-to-text'),
      /还不认识/,
    )
    const vision = inspectWeightHeader(ggufWithArch('qwen35'), 'image-text-to-text')
    assert.equal(vision.needsMmproj, true)
    assert.throws(
      () => inspectWeightHeader(ggufWithArch('qwen2'), 'image-text-to-text'),
      /识图/,
    )
    const fake = new Uint8Array(32)
    fake[0] = 8
    assert.throws(() => inspectWeightHeader(fake, 'text-to-text'), /引擎/)
  })

  it('accepts a speech zip that carries a catalog token file', () => {
    const whisper = new Uint8Array([0x50, 0x4b, 0x03, 0x04])
    const named = new TextEncoder().encode('tiny-tokens.txt')
    const bytes = new Uint8Array(whisper.length + named.length)
    bytes.set(whisper, 0)
    bytes.set(named, whisper.length)
    const ok = inspectWeightHeader(bytes, 'audio-to-text')
    assert.equal(ok.type, 'audio-to-text')
    const plain = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x61])
    assert.throws(() => inspectWeightHeader(plain, 'text-to-audio'), /词表/)
  })

  it('rejects extra input fields and image chat without a projection', () => {
    assert.throws(
      () => assertSlotInput('text-to-text', { text: '你好', tools: [] }),
      /不接受/,
    )
    const vision = slot({ type: 'image-text-to-text', mmproj: false })
    assert.throws(
      () => assertSlotReady(vision, { text: '看图', imageBase64: 'abc' }),
      /视觉投影/,
    )
  })

  it('hides slots until the light app is granted', async () => {
    upsertModelSlot(slot())
    assert.deepEqual(listGrantedModelSlots(false), [])
    assert.equal(listGrantedModelSlots(true).length, 1)
    await assert.rejects(
      () => invokeGrantedModelSlot(false, 'user-slot-abcdef12', { text: '你好' }),
      /还不能用/,
    )
    await assert.rejects(
      () => invokeGrantedModelSlot(true, '/tmp/weight.gguf', { text: '你好' }),
      /编号无效/,
    )
  })
})
