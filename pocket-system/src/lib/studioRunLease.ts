import { hostStorageGet, hostStorageRemove, hostStorageSet } from './hostStorage.ts'
/** Durable Studio Agent run marker. Survives process death; in-memory `busy` does not. */

export const STUDIO_RUN_LEASE_KEY = 'sepzok.studio.runLease.v1'

export type StudioRunLease = {
  appId: string
  startedAt: number
  lastUserPrompt?: string
  taskBrief?: string | null
  /** Android native loop id; UI subscribe hydrates this run after Activity death. */
  nativeRunId?: string
  /** Highest native event seq already applied to the JS transcript. */
  lastAppliedSeq?: number
}

export function readStudioRunLease(): StudioRunLease | null {
  try {
    const raw = hostStorageGet(STUDIO_RUN_LEASE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StudioRunLease>
    const appId = typeof parsed.appId === 'string' ? parsed.appId.trim() : ''
    const startedAt = Number(parsed.startedAt)
    if (!appId || !Number.isFinite(startedAt) || startedAt <= 0) return null
    const lastUserPrompt =
      typeof parsed.lastUserPrompt === 'string'
        ? parsed.lastUserPrompt.slice(0, 800)
        : undefined
    const taskBrief =
      parsed.taskBrief === null
        ? null
        : typeof parsed.taskBrief === 'string'
          ? parsed.taskBrief.slice(0, 600)
          : undefined
    const nativeRunId =
      typeof parsed.nativeRunId === 'string' && parsed.nativeRunId.trim()
        ? parsed.nativeRunId.trim().slice(0, 80)
        : undefined
    const lastAppliedSeq = parseLastAppliedSeq(parsed.lastAppliedSeq)
    return {
      appId,
      startedAt,
      lastUserPrompt,
      taskBrief,
      nativeRunId,
      ...(lastAppliedSeq != null ? { lastAppliedSeq } : {}),
    }
  } catch {
    return null
  }
}

export function writeStudioRunLease(lease: StudioRunLease): void {
  try {
    hostStorageSet(
      STUDIO_RUN_LEASE_KEY,
      JSON.stringify({
        appId: lease.appId,
        startedAt: lease.startedAt,
        ...(lease.lastUserPrompt
          ? { lastUserPrompt: lease.lastUserPrompt.slice(0, 800) }
          : {}),
        ...(lease.taskBrief !== undefined
          ? {
              taskBrief:
                lease.taskBrief === null
                  ? null
                  : String(lease.taskBrief).slice(0, 600),
            }
          : {}),
        ...(lease.nativeRunId
          ? { nativeRunId: lease.nativeRunId.slice(0, 80) }
          : {}),
        ...(typeof lease.lastAppliedSeq === 'number' &&
        Number.isFinite(lease.lastAppliedSeq) &&
        lease.lastAppliedSeq > 0
          ? { lastAppliedSeq: Math.floor(lease.lastAppliedSeq) }
          : {}),
      }),
    )
  } catch {
    /* private mode / quota */
  }
}

export function rememberStudioLeaseAppliedSeq(seq: number): void {
  if (!Number.isFinite(seq) || seq <= 0) return
  const lease = readStudioRunLease()
  if (!lease) return
  const prev = lease.lastAppliedSeq ?? 0
  if (seq <= prev) return
  writeStudioRunLease({ ...lease, lastAppliedSeq: Math.floor(seq) })
}

function parseLastAppliedSeq(raw: unknown): number | undefined {
  const n = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(n) || n <= 0) return undefined
  return Math.floor(n)
}

export function clearStudioRunLease(): void {
  try {
    hostStorageRemove(STUDIO_RUN_LEASE_KEY)
  } catch {
    /* ignore */
  }
}
