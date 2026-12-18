import { isBridgeSource } from './bridgeChannel.ts'
import { t } from './i18n/runtime.ts'
import {
  clampMotionHz,
  emptyMotionSample,
  sampleFromDeviceMotionEvent,
  type MotionHz,
  type MotionPermission,
  type MotionReason,
  type MotionSample,
} from './motionFrame.ts'
import { hasNativeHostRpc, invokeNativeHostRpc } from './nativeHostBridge.ts'

export type { MotionPermission }

export interface MotionCapabilities {
  accelerometer: boolean
  gyroscope: boolean
  rotation: boolean
  permission: MotionPermission
}

export interface MotionStartResult {
  ok: boolean
  reason?: MotionReason | string
  hz?: MotionHz
  permission?: MotionPermission
}

export interface MotionReadingResult extends Partial<MotionSample> {
  ok: boolean
  reason?: MotionReason | string
  permission?: MotionPermission
}

export type MotionBridgeMethod =
  | 'getCapabilities'
  | 'requestPermission'
  | 'start'
  | 'stop'
  | 'getReading'

export interface MotionBridgeRequest {
  source: 'sepzok-motion'
  type: 'request'
  id: number
  method: MotionBridgeMethod
  params?: Record<string, unknown>
}

interface RpcEnvelope {
  ok: boolean
  status: number
  body: Record<string, unknown> & { error?: string }
}

export type MotionSubscribeSample = MotionSample & { ok: true }

type SampleListener = (sample: MotionSubscribeSample) => void

let pumpTimer = 0
const sampleListeners = new Set<SampleListener>()
let lastSample: MotionSample | null = null
let sessionActive = false
let activeHz: MotionHz = 60
const motionConsumers = new Set<string>()
let webMotionHandler: ((ev: DeviceMotionEvent) => void) | null = null
let lastWebEmit = 0
let webPermission: MotionPermission = 'prompt'

export type MotionConsumerId = 'motion' | 'shake'

export function hasNativeMotionBridge(): boolean {
  return hasNativeHostRpc('motionRpc')
}

export function canUseWebMotion(): boolean {
  return typeof window !== 'undefined' && typeof DeviceMotionEvent !== 'undefined'
}

function nativeMotionRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  const raw = invokeNativeHostRpc('motionRpc', method, JSON.stringify(body))
  if (raw == null) {
    throw new Error(t('errors.device.bridgeUnavailable'))
  }
  let parsed: RpcEnvelope
  try {
    parsed = JSON.parse(raw) as RpcEnvelope
  } catch {
    throw new Error(t('errors.device.bridgeInvalidJson'))
  }
  if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
    throw new Error(t('errors.device.bridgeInvalidEnvelope'))
  }
  if (!parsed.body || typeof parsed.body !== 'object') {
    parsed.body = {}
  }
  return parsed
}

function asPermission(raw: unknown): MotionPermission {
  if (raw === 'granted' || raw === 'denied' || raw === 'prompt' || raw === 'unsupported') {
    return raw
  }
  return 'unsupported'
}

function parseSample(body: Record<string, unknown>): MotionSample | null {
  if (Array.isArray(body.samples)) return null
  const t = typeof body.t === 'number' && Number.isFinite(body.t) ? body.t : Date.now()
  const num = (key: string): number | null => {
    const v = body[key]
    return typeof v === 'number' && Number.isFinite(v) ? v : null
  }
  return {
    t,
    ax: num('ax'),
    ay: num('ay'),
    az: num('az'),
    gx: num('gx'),
    gy: num('gy'),
    gz: num('gz'),
    alpha: num('alpha'),
    beta: num('beta'),
    gamma: num('gamma'),
  }
}

export function getMotionCapabilities(): MotionCapabilities {
  if (!hasNativeMotionBridge()) {
    if (canUseWebMotion()) {
      return {
        accelerometer: true,
        gyroscope: false,
        rotation: false,
        permission: webPermission,
      }
    }
    return {
      accelerometer: false,
      gyroscope: false,
      rotation: false,
      permission: 'unsupported',
    }
  }
  const env = nativeMotionRpc('available')
  if (!env.ok) {
    return {
      accelerometer: false,
      gyroscope: false,
      rotation: false,
      permission: 'unsupported',
    }
  }
  return {
    accelerometer: env.body.accelerometer === true,
    gyroscope: env.body.gyroscope === true,
    rotation: env.body.rotation === true,
    permission: asPermission(env.body.permission),
  }
}

async function requestWebMotionPermission(): Promise<MotionPermission> {
  if (!canUseWebMotion()) {
    webPermission = 'unsupported'
    return webPermission
  }
  const ctor = DeviceMotionEvent as typeof DeviceMotionEvent & {
    requestPermission?: () => Promise<string>
  }
  if (typeof ctor.requestPermission === 'function') {
    try {
      const status = await ctor.requestPermission()
      webPermission = asPermission(status)
      return webPermission
    } catch {
      webPermission = 'denied'
      return webPermission
    }
  }
  webPermission = 'granted'
  return webPermission
}

export async function requestMotionPermission(): Promise<MotionPermission> {
  if (!hasNativeMotionBridge()) return requestWebMotionPermission()
  const env = nativeMotionRpc('requestPermission')
  if (!env.ok) return asPermission(env.body.permission) || 'unsupported'
  return asPermission(env.body.permission ?? env.body.status)
}

function asReason(raw: unknown, fallback: MotionReason): MotionReason | string {
  return typeof raw === 'string' && raw ? raw : fallback
}

function startPump(hz: MotionHz): void {
  stopPump()
  const period = Math.round(1000 / hz)
  const tick = () => {
    if (!sessionActive) return
    const reading = readMotionNow()
    if (reading.ok) {
      const sample: MotionSample = {
        t: reading.t ?? Date.now(),
        ax: reading.ax ?? null,
        ay: reading.ay ?? null,
        az: reading.az ?? null,
        gx: reading.gx ?? null,
        gy: reading.gy ?? null,
        gz: reading.gz ?? null,
        alpha: reading.alpha ?? null,
        beta: reading.beta ?? null,
        gamma: reading.gamma ?? null,
      }
      lastSample = sample
      const pushed: MotionSubscribeSample = { ok: true, ...sample }
      for (const fn of sampleListeners) {
        try {
          fn(pushed)
        } catch {
          /* ignore subscriber errors */
        }
      }
    }
    pumpTimer = setTimeout(tick, period) as unknown as number
  }
  pumpTimer = setTimeout(tick, period) as unknown as number
}

function stopPump(): void {
  if (pumpTimer) {
    clearTimeout(pumpTimer)
    pumpTimer = 0
  }
}

export function addMotionSampleListener(fn: SampleListener): () => void {
  sampleListeners.add(fn)
  return () => {
    sampleListeners.delete(fn)
  }
}

function detachWebMotion(): void {
  if (webMotionHandler && typeof window !== 'undefined') {
    window.removeEventListener('devicemotion', webMotionHandler)
  }
  webMotionHandler = null
  lastWebEmit = 0
}

function pushSample(sample: MotionSample): void {
  lastSample = sample
  const pushed: MotionSubscribeSample = { ok: true, ...sample }
  for (const fn of sampleListeners) {
    try {
      fn(pushed)
    } catch {
      /* ignore subscriber errors */
    }
  }
}

function attachWebMotion(hz: MotionHz): void {
  detachWebMotion()
  const minGap = Math.round(1000 / hz)
  webMotionHandler = (ev: DeviceMotionEvent) => {
    if (!sessionActive) return
    const now = Date.now()
    if (now - lastWebEmit < minGap) return
    const sample = sampleFromDeviceMotionEvent(ev, now)
    if (!sample) return
    lastWebEmit = now
    pushSample(sample)
  }
  window.addEventListener('devicemotion', webMotionHandler)
}

function haltMotionSession(): void {
  stopPump()
  detachWebMotion()
  sessionActive = false
  lastSample = null
  if (!hasNativeMotionBridge()) return
  try {
    nativeMotionRpc('stop')
  } catch {
    /* stop must not throw */
  }
}

export async function startMotion(
  hzRaw: unknown,
  consumer: MotionConsumerId = 'motion',
): Promise<MotionStartResult> {
  if (sessionActive) {
    motionConsumers.add(consumer)
    return { ok: true, hz: activeHz }
  }
  const hz = clampMotionHz(hzRaw)
  if (!hasNativeMotionBridge()) {
    const permission = await requestWebMotionPermission()
    if (permission === 'unsupported') {
      return { ok: false, reason: 'unsupported', permission }
    }
    if (permission === 'denied') {
      return { ok: false, reason: 'permission', permission }
    }
    sessionActive = true
    activeHz = hz
    motionConsumers.add(consumer)
    attachWebMotion(hz)
    return { ok: true, hz, permission }
  }
  const env = nativeMotionRpc('start', { hz })
  if (!env.ok) {
    return {
      ok: false,
      reason: asReason(env.body.error ?? env.body.reason, 'unsupported'),
      permission: asPermission(env.body.permission),
    }
  }
  if (env.body.ok === false) {
    return {
      ok: false,
      reason: typeof env.body.reason === 'string' ? env.body.reason : 'unsupported',
      permission: asPermission(env.body.permission),
    }
  }
  sessionActive = true
  activeHz = hz
  motionConsumers.add(consumer)
  startPump(hz)
  return { ok: true, hz, permission: asPermission(env.body.permission) }
}

export function stopMotion(consumer: MotionConsumerId = 'motion'): { ok: boolean } {
  motionConsumers.delete(consumer)
  if (motionConsumers.size > 0) return { ok: true }
  haltMotionSession()
  return { ok: true }
}

export function releaseAllMotion(): void {
  motionConsumers.clear()
  haltMotionSession()
  webPermission = 'prompt'
  if (!hasNativeMotionBridge()) return
  try {
    nativeMotionRpc('releaseAll')
  } catch {
    /* ignore */
  }
}

function readMotionNow(): MotionReadingResult {
  if (!hasNativeMotionBridge()) {
    if (!canUseWebMotion()) return { ok: false, reason: 'unsupported' }
    if (!sessionActive) return { ok: false, reason: 'idle' }
    if (lastSample) return { ok: true, ...lastSample }
    return { ok: false, reason: 'idle' }
  }
  if (!sessionActive) return { ok: false, reason: 'idle' }
  const env = nativeMotionRpc('reading')
  if (!env.ok) {
    return {
      ok: false,
      reason: asReason(env.body.error ?? env.body.reason, 'unsupported'),
    }
  }
  if (env.body.ok === false) {
    return {
      ok: false,
      reason: typeof env.body.reason === 'string' ? env.body.reason : 'idle',
    }
  }
  const sample = parseSample(env.body)
  if (!sample) return { ok: false, reason: 'unsupported' }
  if (sample.ax == null && sample.ay == null && sample.az == null) {
    return { ok: false, reason: 'idle' }
  }
  lastSample = sample
  return { ok: true, ...sample }
}

export function getMotionReading(): MotionReadingResult {
  if (!hasNativeMotionBridge()) {
    if (!canUseWebMotion()) return { ok: false, reason: 'unsupported' }
    if (!sessionActive) {
      return { ok: false, reason: 'idle', ...emptyMotionSample() }
    }
    if (lastSample) return { ok: true, ...lastSample }
    return { ok: false, reason: 'idle', ...emptyMotionSample() }
  }
  if (!sessionActive) {
    return { ok: false, reason: 'idle', ...emptyMotionSample() }
  }
  if (lastSample) return { ok: true, ...lastSample }
  return readMotionNow()
}

export function isMotionBridgeRequest(data: unknown): data is MotionBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as MotionBridgeRequest
  return (
    isBridgeSource(d.source, 'sepzok-motion') &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string'
  )
}

export async function handleMotionBridgeRequest(
  req: MotionBridgeRequest,
): Promise<unknown> {
  switch (req.method) {
    case 'getCapabilities':
      return getMotionCapabilities()
    case 'requestPermission':
      return requestMotionPermission()
    case 'start':
      return startMotion(req.params?.hz)
    case 'stop':
      return stopMotion()
    case 'getReading':
      return getMotionReading()
    default:
      return { ok: false, reason: `unknown:${String((req as MotionBridgeRequest).method)}` }
  }
}
