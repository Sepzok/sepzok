/**
 * Material todos the node posts for the phone to pull.
 * The node never opens a host-session toward the phone.
 * Badge refresh runs after the device snapshot, only for peers already online.
 */
import { useSyncExternalStore } from 'react'
import { callModuleCapability } from '../../node-mesh/web/capabilityPick.ts'
import { requestMineSensorConsent } from '../../../src/lib/meshBridge.ts'

export const MATERIAL_TODO_SLOT = 'sepzok.workspace'
const BADGE_MS = 2_000

export type MaterialTodo = {
  origin: string
  requestId: string
  turnId: string
  purpose: string
  requesterName: string
}

export type MaterialBytes = {
  base64: string
  contentType: string
  pathname: string
}

type CaptureSlot = 'speech.mic' | 'device.camera'

type TodoSnapshot = {
  rev: number
  byOrigin: Record<string, MaterialTodo[]>
}

let snapshot: TodoSnapshot = { rev: 0, byOrigin: {} }
const listeners = new Set<() => void>()
let captureHook: ((slot: CaptureSlot) => Promise<MaterialBytes | null>) | null =
  null

export function setMaterialCaptureForTests(
  fn: ((slot: CaptureSlot) => Promise<MaterialBytes | null>) | null,
): void {
  captureHook = fn
}

export function resetMaterialTodos(): void {
  snapshot = { rev: 0, byOrigin: {} }
  captureHook = null
}

function emit(byOrigin: Record<string, MaterialTodo[]>): void {
  snapshot = { rev: snapshot.rev + 1, byOrigin }
  for (const fn of listeners) fn()
}

export function readMaterialTodoSnapshot(): TodoSnapshot {
  return snapshot
}

export function subscribeMaterialTodos(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function materialTodoCount(origin: string): number {
  return snapshot.byOrigin[origin]?.length ?? 0
}

export function useMaterialTodoCount(origin: string | undefined): number {
  const snap = useSyncExternalStore(
    subscribeMaterialTodos,
    readMaterialTodoSnapshot,
    readMaterialTodoSnapshot,
  )
  if (!origin) return 0
  return snap.byOrigin[origin]?.length ?? 0
}

function sleepMiss(): Promise<{ ok: false; status: number; body: Record<string, unknown> }> {
  return new Promise((resolve) => {
    setTimeout(() => resolve({ ok: false, status: 0, body: {} }), BADGE_MS)
  })
}

function asTodos(origin: string, body: Record<string, unknown>, name: string): MaterialTodo[] {
  const rows = Array.isArray(body.pendings) ? body.pendings : []
  const out: MaterialTodo[] = []
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    const rec = row as Record<string, unknown>
    if (rec.kind !== 'material') continue
    const requestId = String(rec.requestId || '').trim()
    if (!requestId) continue
    out.push({
      origin,
      requestId,
      turnId: String(rec.turnId || '').trim(),
      purpose: String(rec.purpose || rec.reason || '').trim(),
      requesterName: name,
    })
  }
  return out
}

/** Pull pending material todos. Offline rows are skipped and cleared. */
export async function refreshMaterialTodoBadges(
  rows: readonly { origin: string; online: boolean; name?: string }[],
): Promise<void> {
  const byOrigin: Record<string, MaterialTodo[]> = {}
  await Promise.all(
    rows
      .filter((row) => row.online && row.origin)
      .map(async (row) => {
        const env = await Promise.race([
          callModuleCapability({
            peerOrigin: row.origin,
            slot: MATERIAL_TODO_SLOT,
            method: 'pending',
            body: {},
          }),
          sleepMiss(),
        ])
        byOrigin[row.origin] = env.ok
          ? asTodos(row.origin, env.body, row.name || '')
          : []
      }),
  )
  emit(byOrigin)
}

function slotForPurpose(purpose: string, prefer?: CaptureSlot): CaptureSlot {
  if (prefer) return prefer
  return /录音|麦克风|mic|record/i.test(purpose) ? 'speech.mic' : 'device.camera'
}

async function captureOnThisDevice(slot: CaptureSlot): Promise<MaterialBytes | null> {
  if (captureHook) return captureHook(slot)
  const media = globalThis.navigator?.mediaDevices
  if (!media || typeof media.getUserMedia !== 'function') return null
  if (slot !== 'device.camera') return null
  const stream = await media.getUserMedia({ video: { facingMode: 'environment' } })
  try {
    const video = document.createElement('video')
    video.srcObject = stream
    await video.play()
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth || 640
    canvas.height = video.videoHeight || 480
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(video, 0, 0)
    const url = canvas.toDataURL('image/jpeg', 0.8)
    const base64 = url.replace(/^data:image\/jpeg;base64,/, '')
    return {
      base64,
      contentType: 'image/jpeg',
      pathname: `material/${Date.now()}.jpg`,
    }
  } finally {
    stream.getTracks().forEach((track) => track.stop())
  }
}

/**
 * Person finishes the capture page, then bytes are written on the node.
 * A denied gesture does not post anything.
 */
export async function submitMaterialCapture(opts: {
  origin: string
  requestId: string
  turnId?: string
  purpose?: string
  requesterName?: string
  slot?: CaptureSlot
}): Promise<{ ok: boolean; error?: string }> {
  const slot = slotForPurpose(opts.purpose || '', opts.slot)
  const consent = await requestMineSensorConsent({
    slot,
    sessionId: opts.requestId,
    requesterName: opts.requesterName,
    purpose: opts.purpose,
  })
  if (!consent.allowed) return { ok: false, error: 'denied' }
  const captured =
    slot === 'speech.mic'
      ? consent.captured
      : consent.captured ?? (await captureOnThisDevice(slot))
  if (!captured || !captured.base64) {
    return { ok: false, error: slot === 'speech.mic' ? 'record_failed' : 'capture_failed' }
  }
  const env = await callModuleCapability({
    peerOrigin: opts.origin,
    slot: MATERIAL_TODO_SLOT,
    method: 'material',
    body: {
      turnId: opts.turnId || '',
      requestId: opts.requestId,
      base64: captured.base64,
      contentType: captured.contentType,
    },
  })
  if (!env.ok) {
    return { ok: false, error: String(env.body.error || 'material_failed') }
  }
  return { ok: true }
}

export async function fulfillFirstMaterialTodo(
  origin: string,
): Promise<{ ok: boolean; error?: string }> {
  const todo = snapshot.byOrigin[origin]?.[0]
  if (!todo) return { ok: false, error: 'no_todo' }
  return submitMaterialCapture(todo)
}
