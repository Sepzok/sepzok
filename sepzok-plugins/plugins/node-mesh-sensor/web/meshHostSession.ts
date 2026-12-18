/**
 * Product caller for mine peer mic/camera host-session.
 * Opens session (peer shows consent) then returns a handle; media pull is host-rpc.
 */
import {
  registerLocalHostSlotProbe,
  type HostCapabilitySlot,
} from '../../node-mesh/web/hostCapabilityMesh.ts'
import { callHostCapability } from '../../node-mesh/web/capabilityPick.ts'
import { resolveMineSlot } from '../../node-mesh/web/invokeMineSlot.ts'
import { ensureLocalMineDevice } from '../../../src/lib/mineBridge.ts'
import { hostSlotTitle } from '../../node-mesh/web/hostSlotTitles.ts'

export type MinePeerSensorSession = {
  peerOrigin: string
  sessionId: string
  slot: 'speech.mic' | 'device.camera'
  deviceName?: string
  close: () => void
}

/**
 * Open a consented host-session on a ready mine peer.
 * A remembered peer still opens when this device is ready.
 * Device pick runs only inside invokeMineSlotSession.
 */
export async function openMinePeerSensorSession(
  slot: 'speech.mic' | 'device.camera',
  isLocalTrulyReady: () => boolean,
): Promise<MinePeerSensorSession | null> {
  registerLocalHostSlotProbe(slot as HostCapabilitySlot, isLocalTrulyReady)
  const target = await resolveMineSlot(slot)
  if (target.kind !== 'peer') return null
  const opened = await callHostCapability({
    id: slot,
    method: 'open',
    target: target.origin,
    body: {
      requesterName: ensureLocalMineDevice().name?.trim() || '本机',
      purpose: hostSlotTitle(slot).purpose,
    },
  })
  if (!opened.ok) {
    const code = typeof opened.body.code === 'string' ? opened.body.code : 'host_session_failed'
    const err =
      typeof opened.body.error === 'string'
        ? opened.body.error
        : '对面没有允许使用麦克风或相机'
    throw Object.assign(new Error(err), { code })
  }
  const sessionId = typeof opened.body.sessionId === 'string' ? opened.body.sessionId : ''
  if (!sessionId) {
    throw Object.assign(new Error('对面没有打开会话'), { code: 'host_session_failed' })
  }
  let closed = false
  return {
    peerOrigin: target.origin,
    sessionId,
    slot,
    deviceName: target.deviceName,
    close: () => {
      if (closed) return
      closed = true
      void callHostCapability({
        id: slot,
        method: 'close',
        target: target.origin,
        body: { sessionId },
      }).catch(() => undefined)
    },
  }
}

/** One-shot PCM / status pull after session open (peer host-rpc). */
export async function pullMinePeerMicSnapshot(
  session: MinePeerSensorSession,
): Promise<{
  ok: boolean
  audioBase64?: string
  sampleRate?: number
  error?: string
}> {
  const env = await callHostCapability({
    id: 'speech.mic',
    method: 'oneshot',
    target: session.peerOrigin,
    body: { sessionId: session.sessionId, ms: 800 },
  })
  if (!env.ok) {
    return {
      ok: false,
      error:
        typeof env.body.error === 'string'
          ? env.body.error
          : '对面麦克风读取失败',
    }
  }
  const { readDeliveredBlob } = await import('../../node-mesh/web/capabilityKernel/index.ts')
  const audioBase64 = await readDeliveredBlob(env.body, 'audioBase64')
  const sampleRate =
    typeof env.body.sampleRate === 'number' ? env.body.sampleRate : 16_000
  if (!audioBase64) {
    return { ok: false, error: '对面没有返回录音' }
  }
  return { ok: true, audioBase64, sampleRate }
}

/** Still JPEG pull after camera host-session (peer host-rpc). */
export async function pullMinePeerCameraFrame(
  session: MinePeerSensorSession,
  opts?: { maxShortSide?: number; facing?: string },
): Promise<{
  ok: boolean
  imageBase64?: string
  handle?: string
  mime?: string
  error?: string
}> {
  if (session.slot !== 'device.camera') {
    return { ok: false, error: '会话不是相机' }
  }
  const env = await callHostCapability({
    id: 'device.camera',
    method: 'frame',
    target: session.peerOrigin,
    body: {
      sessionId: session.sessionId,
      maxShortSide: opts?.maxShortSide ?? 720,
      facing: opts?.facing ?? 'environment',
    },
  })
  if (!env.ok) {
    return {
      ok: false,
      error:
        typeof env.body.error === 'string'
          ? env.body.error
          : '对面相机取帧失败',
    }
  }
  const handle =
    typeof env.body.deliveryHandle === 'string' ? env.body.deliveryHandle : ''
  const imageBase64 =
    typeof env.body.imageBase64 === 'string' ? env.body.imageBase64 : undefined
  const mime =
    typeof env.body.deliveryContentType === 'string'
      ? env.body.deliveryContentType
      : typeof env.body.mime === 'string'
        ? env.body.mime
        : 'image/jpeg'
  if (!imageBase64 && !handle) {
    return { ok: false, error: '对面没有返回画面' }
  }
  return { ok: true, imageBase64, handle: handle || undefined, mime }
}
