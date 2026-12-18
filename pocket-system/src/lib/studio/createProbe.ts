import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'

/**
 * 首版探针：每个应用的创作会话记三项——耗时、是否做出第一版、确认次数。
 * 只记录，不进发版门。
 */
export const CREATE_PROBE_STORAGE_KEY = 'sepzok.studio.createProbe.v1'
const MAX_ROWS = 20

export type CreateProbeRow = {
  appId: string
  startedAt: number
  /** Milliseconds from the first run to the first usable version; null while pending. */
  firstVersionMs: number | null
  built: boolean
  confirms: number
}

let rows: CreateProbeRow[] | null = null

function load(): CreateProbeRow[] {
  if (rows) return rows
  try {
    const raw = hostStorageGet(CREATE_PROBE_STORAGE_KEY)
    const parsed = raw ? (JSON.parse(raw) as unknown) : []
    rows = Array.isArray(parsed) ? (parsed as CreateProbeRow[]) : []
  } catch {
    rows = []
  }
  return rows
}

function save(): void {
  try {
    hostStorageSet(CREATE_PROBE_STORAGE_KEY, JSON.stringify(load()))
  } catch {
    // Quota / private mode: keep the in-memory rows.
  }
}

function open(appId: string): CreateProbeRow | undefined {
  const list = load()
  for (let i = list.length - 1; i >= 0; i -= 1) {
    if (list[i].appId === appId) return list[i]
  }
  return undefined
}

/** First run on a blank starter opens a row; later runs on the same app reuse it. */
export function noteCreateRunStart(appId: string, now = Date.now()): void {
  if (open(appId)) return
  const list = load()
  list.push({ appId, startedAt: now, firstVersionMs: null, built: false, confirms: 0 })
  while (list.length > MAX_ROWS) list.shift()
  save()
}

export function noteCreateConfirm(appId: string): void {
  const row = open(appId)
  if (!row || row.built) return
  row.confirms += 1
  save()
}

/** A settled run left the app with files: this is the first version. */
export function noteCreateBuilt(appId: string, now = Date.now()): void {
  const row = open(appId)
  if (!row || row.built) return
  row.built = true
  row.firstVersionMs = Math.max(0, now - row.startedAt)
  save()
}

export function readCreateProbe(): CreateProbeRow[] {
  return load().map((row) => ({ ...row }))
}

/** Test seam. */
export function resetCreateProbe(): void {
  rows = []
}
