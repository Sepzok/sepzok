/**
 * DEV / CDP mine-device circle actions for hostProbe.
 */
import type { MineRecordRevision } from '../../../src/lib/mineBridge.ts'
import * as mineDevicesApi from '../../../src/lib/mineBridge.ts'

export function hostProbeMineDevices(
  action: string,
  body: Record<string, unknown> = {},
): { ok: true; [k: string]: unknown } | { ok: false; error: string } {
  try {
    const mine = mineDevicesApi
    const act = String(action || '').trim()
    // Mutating mine-space / mine-peer actions stay DEV-only (probe surface).
    if (
      act === 'placeApp' ||
      act === 'syncMinePeer' ||
      act === 'propose' ||
      act === 'confirm' ||
      act === 'join' ||
      act === 'cancelPending' ||
      act === 'remove' ||
      act === 'noteOther' ||
      act === 'commitRecord' ||
      act === 'applyRecord' ||
      act === 'startCreateJob' ||
      act === 'checkpoint' ||
      act === 'takeoverCreate'
    ) {
      if (import.meta.env.DEV !== true) {
        return { ok: false, error: 'DEV only' }
      }
    }
    if (act === 'ensureLocal') {
      const device =
        typeof body.name === 'string' && body.name.trim()
          ? mine.ensureLocalMineDevice(body.name.trim())
          : mine.ensureLocalMineDevice()
      return { ok: true, device }
    }
    if (act === 'listMine') {
      return { ok: true, devices: mine.listMineCircleDevices() }
    }
    if (act === 'listPending') {
      return { ok: true, devices: mine.listPendingMineJoins() }
    }
    if (act === 'propose') {
      const deviceId = String(body.deviceId || '').trim()
      const suggestedName = String(body.suggestedName || body.name || '').trim()
      if (!deviceId || !suggestedName) {
        return { ok: false, error: 'deviceId and suggestedName required' }
      }
      const device = mine.proposeMineJoin({
        deviceId,
        suggestedName,
        origin: typeof body.origin === 'string' ? body.origin : undefined,
        anonymousId:
          typeof body.anonymousId === 'string' ? body.anonymousId : undefined,
      })
      return { ok: true, device }
    }
    if (act === 'confirm') {
      const deviceId = String(body.deviceId || '').trim()
      const name = String(body.name || '').trim()
      if (!deviceId || !name) {
        return { ok: false, error: 'deviceId and name required' }
      }
      const device = mine.confirmMineJoin(deviceId, name)
      return { ok: true, device }
    }
    if (act === 'join') {
      const deviceId = String(body.deviceId || '').trim()
      const name = String(body.name || '').trim()
      if (!deviceId || !name) {
        return { ok: false, error: 'deviceId and name required' }
      }
      const device = mine.joinMineDevice({
        deviceId,
        name,
        suggestedName:
          typeof body.suggestedName === 'string'
            ? body.suggestedName
            : undefined,
        origin: typeof body.origin === 'string' ? body.origin : undefined,
        anonymousId:
          typeof body.anonymousId === 'string' ? body.anonymousId : undefined,
      })
      return { ok: true, device }
    }
    if (act === 'cancelPending') {
      const deviceId = String(body.deviceId || '').trim()
      if (!deviceId) return { ok: false, error: 'deviceId required' }
      mine.cancelMineJoin(deviceId)
      return { ok: true }
    }
    if (act === 'remove') {
      const deviceId = String(body.deviceId || '').trim()
      if (!deviceId) return { ok: false, error: 'deviceId required' }
      mine.removeMineDevice(deviceId)
      return { ok: true }
    }
    if (act === 'noteOther') {
      const deviceId = String(body.deviceId || '').trim()
      const name = String(body.name || '').trim() || '设备'
      if (!deviceId) return { ok: false, error: 'deviceId required' }
      const device = mine.noteOtherPeerDevice({
        deviceId,
        name,
        origin: typeof body.origin === 'string' ? body.origin : undefined,
        anonymousId:
          typeof body.anonymousId === 'string' ? body.anonymousId : undefined,
      })
      return { ok: true, device }
    }
    if (act === 'placeApp') {
      const id = String(body.packageKey || body.appId || '').trim()
      if (!id) return { ok: false, error: 'packageKey required' }
      mine.placeAppInMineSpace(id)
      void mine.registerMineSyncNativeHints()
      return { ok: true }
    }
    if (act === 'setShareScope') {
      const id = String(body.packageKey || body.appId || '').trim()
      if (!id) return { ok: false, error: 'packageKey required' }
      const mode = String(body.mode || '').trim()
      if (mode !== 'all' && mode !== 'none' && mode !== 'peers') {
        return { ok: false, error: 'mode must be all|none|peers' }
      }
      const peerIds = Array.isArray(body.peerIds)
        ? body.peerIds.map((x: unknown) => String(x || '').trim()).filter(Boolean)
        : undefined
      mine.setMineShareScope(id, {
        mode,
        ...(mode === 'peers' ? { peerIds } : {}),
      })
      void mine.registerMineSyncNativeHints()
      return { ok: true, scope: mine.getMineShareScope(id) }
    }
    if (act === 'getShareScope') {
      const id = String(body.packageKey || body.appId || '').trim()
      if (!id) return { ok: false, error: 'packageKey required' }
      return { ok: true, scope: mine.getMineShareScope(id) }
    }
    if (act === 'syncMinePeer') {
      const peerOrigin = String(body.peerOrigin || body.peerBaseUrl || '').trim()
      if (!peerOrigin) return { ok: false, error: 'peerOrigin required' }
      const ownerToken =
        typeof body.ownerToken === 'string' ? body.ownerToken.trim() : undefined
      void mine.syncMinePeerStorage({
        peerOrigin,
        ...(ownerToken ? { ownerToken } : {}),
        localBaseUrl:
          typeof body.localBaseUrl === 'string'
            ? body.localBaseUrl
            : undefined,
      })
      return { ok: true, started: true, peerOrigin }
    }
    if (act === 'mayExport') {
      const id = String(body.packageKey || body.appId || '').trim()
      const peerId = String(body.peerDeviceId || body.deviceId || '').trim()
      if (peerId) {
        return {
          ok: true,
          mayExport: mine.mayExportAppToMinePeer(id, peerId),
          peerDeviceId: peerId,
        }
      }
      return { ok: true, mayExport: mine.mayExportAppRecords(id) }
    }
    if (act === 'commitRecord') {
      const packageKey = String(body.packageKey || '').trim()
      const key = String(body.key || '').trim()
      const value = String(body.value ?? '')
      const parentRev =
        body.parentRev == null || body.parentRev === ''
          ? null
          : String(body.parentRev)
      const localDeviceId = String(body.localDeviceId || '').trim()
      const mineDeviceIds = Array.isArray(body.mineDeviceIds)
        ? body.mineDeviceIds.map((x) => String(x))
        : []
      if (!packageKey || !key || !localDeviceId) {
        return { ok: false, error: 'packageKey, key, localDeviceId required' }
      }
      const record = mine.commitMineRecord({
        packageKey,
        key,
        value,
        parentRev,
        mineDeviceIds,
        localDeviceId,
      })
      return { ok: true, record }
    }
    if (act === 'applyRecord') {
      const local = body.local as MineRecordRevision | undefined
      const remote = body.remote as MineRecordRevision | undefined
      if (!remote || typeof remote !== 'object') {
        return { ok: false, error: 'remote required' }
      }
      const result = mine.applyMineRecordRemote(local, remote, {
        bothWereOffline: body.bothWereOffline === true,
      })
      return { ok: true, ...result }
    }
    if (act === 'startCreateJob') {
      const job = mine.startMineCreateJob({
        jobId: String(body.jobId || '').trim() || `job_${Date.now()}`,
        appId: String(body.appId || '').trim() || 'app',
        runnerDeviceId: String(body.runnerDeviceId || '').trim() || 'phone',
        leaseHome:
          body.leaseHome === 'cloud' || body.leaseHome === 'desk'
            ? body.leaseHome
            : 'phone',
      })
      return { ok: true, job }
    }
    if (act === 'checkpoint') {
      const leaseToken = Number(body.leaseToken)
      const runnerDeviceId = String(body.runnerDeviceId || '').trim()
      const toolArgsJson =
        typeof body.toolArgsJson === 'string' ? body.toolArgsJson : '{}'
      const fileDigests =
        body.fileDigests && typeof body.fileDigests === 'object'
          ? (body.fileDigests as Record<string, string>)
          : {}
      const job = mine.appendMineCreateCheckpoint(leaseToken, runnerDeviceId, {
        toolArgsJson,
        fileDigests,
      })
      if (!job) {
        return { ok: false, error: 'checkpoint rejected (stale lease)' }
      }
      return { ok: true, job }
    }
    if (act === 'takeoverCreate') {
      const runnerDeviceId = String(body.runnerDeviceId || '').trim()
      if (!runnerDeviceId) return { ok: false, error: 'runnerDeviceId required' }
      const held = mine.loadMineCreateJob()
      if (held) {
        held.heartbeatAt = Date.now() - 60_000
        mine.saveMineCreateJob(held)
      }
      const job = mine.takeMineCreateLease(runnerDeviceId)
      return { ok: true, job, last: job ? mine.lastMineCreateCheckpoint(job) : null }
    }
    return { ok: false, error: `unknown mineDevices action: ${act}` }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}
