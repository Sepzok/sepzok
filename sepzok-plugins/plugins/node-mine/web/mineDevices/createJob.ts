/**
 * E11: create/agent job handoff across mine devices.
 * One runner at a time; checkpoints carry full tool args + file digests.
 */

import { hostStorageGet, hostStorageSet } from '../../../../src/lib/hostStorage.ts'
import type { MineCreateCheckpoint, MineCreateJob } from '../../../../src/lib/mineBridge.ts'
export type { MineCreateCheckpoint, MineCreateJob } from '../../../../src/lib/mineBridge.ts'

export const MINE_CREATE_JOB_KEY = 'sepzok.mineCreateJob.v1'





const HEARTBEAT_STALE_MS = 30_000

export function loadMineCreateJob(): MineCreateJob | null {
  try {
    const raw = hostStorageGet(MINE_CREATE_JOB_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<MineCreateJob>
    if (
      typeof parsed.jobId !== 'string' ||
      typeof parsed.appId !== 'string' ||
      typeof parsed.runnerDeviceId !== 'string' ||
      typeof parsed.leaseToken !== 'number'
    ) {
      return null
    }
    return parsed as MineCreateJob
  } catch {
    return null
  }
}

export function saveMineCreateJob(job: MineCreateJob): void {
  try {
    hostStorageSet(MINE_CREATE_JOB_KEY, JSON.stringify(job))
  } catch {
    /* ignore */
  }
}

export function startMineCreateJob(input: {
  jobId: string
  appId: string
  runnerDeviceId: string
  leaseHome: MineCreateJob['leaseHome']
}): MineCreateJob {
  const job: MineCreateJob = {
    jobId: input.jobId,
    appId: input.appId,
    leaseToken: 1,
    runnerDeviceId: input.runnerDeviceId,
    leaseHome: input.leaseHome,
    heartbeatAt: Date.now(),
    checkpoints: [],
    status: 'running',
  }
  saveMineCreateJob(job)
  return job
}

export function heartbeatMineCreateJob(
  leaseToken: number,
  runnerDeviceId: string,
): MineCreateJob | null {
  const job = loadMineCreateJob()
  if (!job || job.status !== 'running') return null
  if (job.leaseToken !== leaseToken) return null
  if (job.runnerDeviceId !== runnerDeviceId) return null
  job.heartbeatAt = Date.now()
  saveMineCreateJob(job)
  return job
}

export function appendMineCreateCheckpoint(
  leaseToken: number,
  runnerDeviceId: string,
  checkpoint: Omit<MineCreateCheckpoint, 'seq' | 'at'> & { at?: number },
): MineCreateJob | null {
  const job = loadMineCreateJob()
  if (!job || job.status !== 'running') return null
  if (job.leaseToken !== leaseToken) return null
  if (job.runnerDeviceId !== runnerDeviceId) return null
  const seq =
    job.checkpoints.length === 0
      ? 1
      : Math.max(...job.checkpoints.map((c) => c.seq)) + 1
  job.checkpoints.push({
    seq,
    at: checkpoint.at ?? Date.now(),
    toolArgsJson: checkpoint.toolArgsJson,
    fileDigests: { ...checkpoint.fileDigests },
    ...(checkpoint.summary ? { summary: checkpoint.summary.slice(0, 400) } : {}),
  })
  job.heartbeatAt = Date.now()
  saveMineCreateJob(job)
  return job
}

export function isMineCreateLeaseStale(
  job: MineCreateJob,
  now: number = Date.now(),
): boolean {
  return now - job.heartbeatAt > HEARTBEAT_STALE_MS
}

/**
 * Take over a stale or released lease from another mine device.
 * Returns null if still held by a fresh runner with a higher/equal token mismatch.
 */
export function takeMineCreateLease(
  claimantDeviceId: string,
  expectedMinToken?: number,
): MineCreateJob | null {
  const job = loadMineCreateJob()
  if (!job || job.status !== 'running') return null
  if (
    expectedMinToken != null &&
    job.leaseToken < expectedMinToken
  ) {
    return null
  }
  if (
    job.runnerDeviceId !== claimantDeviceId &&
    !isMineCreateLeaseStale(job)
  ) {
    return null
  }
  job.leaseToken += 1
  job.runnerDeviceId = claimantDeviceId
  job.heartbeatAt = Date.now()
  saveMineCreateJob(job)
  return job
}

export function lastMineCreateCheckpoint(
  job: MineCreateJob,
): MineCreateCheckpoint | null {
  if (job.checkpoints.length === 0) return null
  return job.checkpoints.reduce((a, b) => (a.seq >= b.seq ? a : b))
}

/** Reject writes that still carry an old token after takeover. */
export function assertMineCreateLease(
  leaseToken: number,
  runnerDeviceId: string,
): MineCreateJob {
  const job = loadMineCreateJob()
  if (!job) throw new Error('no create job')
  if (job.leaseToken !== leaseToken) {
    throw new Error('stale create lease token')
  }
  if (job.runnerDeviceId !== runnerDeviceId) {
    throw new Error('create lease held by another device')
  }
  return job
}
