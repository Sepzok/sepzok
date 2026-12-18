/**
 * Local tip revision per mine-space user record (packageKey + key).
 * Parent chain for commitMineRecord; not the feature edition tip.
 */

import { hostStorageGet, hostStorageSet } from '../../../../src/lib/hostStorage.ts'
import type { MineRecordRevision } from './recordSync.ts'

export const MINE_RECORD_TIPS_KEY = 'sepzok.mineRecordTips.v1'

type TipBag = Record<string, MineRecordRevision>

function tipId(packageKey: string, key: string): string {
  return `${packageKey.trim()}\u0000${key.trim()}`
}

function loadBag(): TipBag {
  try {
    const raw = hostStorageGet(MINE_RECORD_TIPS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return {}
    return parsed as TipBag
  } catch {
    return {}
  }
}

function saveBag(bag: TipBag): void {
  try {
    hostStorageSet(MINE_RECORD_TIPS_KEY, JSON.stringify(bag))
  } catch {
    /* ignore */
  }
}

export function getMineRecordTip(
  packageKey: string,
  key: string,
): MineRecordRevision | null {
  const id = tipId(packageKey, key)
  if (!packageKey.trim() || !key.trim()) return null
  return loadBag()[id] ?? null
}

export function setMineRecordTip(rev: MineRecordRevision): void {
  const id = tipId(rev.packageKey, rev.key)
  if (!id.includes('\u0000')) return
  const bag = loadBag()
  bag[id] = rev
  saveBag(bag)
}

/** Test helper. */
export function clearMineRecordTips(): void {
  saveBag({})
}
