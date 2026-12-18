import type { AppFileMap } from '../types.ts'
import { createPlanFeatureItems, type CreatePlan } from './studio/createPlan.ts'
import { isPlanDocPath } from './studio/planFiles.ts'

export type PlanDiffResult = {
  goalChanged: boolean
  olderGoal: string
  currentGoal: string
  addedItems: string[]
  removedItems: string[]
  keptItems: string[]
}

export function diffCreatePlans(
  older: CreatePlan | null | undefined,
  current: CreatePlan | null | undefined,
): PlanDiffResult {
  const olderGoal = (older?.goal ?? '').trim()
  const currentGoal = (current?.goal ?? '').trim()
  const olderLabels = createPlanFeatureItems(older)
    .map((item) => item.label.trim())
    .filter(Boolean)
  const currentLabels = createPlanFeatureItems(current)
    .map((item) => item.label.trim())
    .filter(Boolean)
  const olderSet = new Set(olderLabels)
  const currentSet = new Set(currentLabels)
  const addedItems = currentLabels.filter((label) => !olderSet.has(label))
  const removedItems = olderLabels.filter((label) => !currentSet.has(label))
  const keptItems = currentLabels.filter((label) => olderSet.has(label))
  return {
    goalChanged: olderGoal !== currentGoal,
    olderGoal,
    currentGoal,
    addedItems,
    removedItems,
    keptItems,
  }
}

export type FileDiffStatus = 'added' | 'removed' | 'modified'

export type AppFileDiffEntry = {
  path: string
  status: FileDiffStatus
  addedLines: number
  removedLines: number
}

function countLines(text: string): number {
  if (!text) return 0
  return text.split('\n').length
}

function lineDelta(older: string, current: string): { added: number; removed: number } {
  const a = older ? older.split('\n') : []
  const b = current ? current.split('\n') : []
  const counts = new Map<string, number>()
  for (const line of a) counts.set(line, (counts.get(line) ?? 0) + 1)
  let shared = 0
  for (const line of b) {
    const c = counts.get(line) ?? 0
    if (c > 0) {
      shared += 1
      counts.set(line, c - 1)
    }
  }
  return {
    added: Math.max(0, b.length - shared),
    removed: Math.max(0, a.length - shared),
  }
}

/** Compare code/data files between an older version and current files (ignores plan docs). */
export function diffAppFiles(
  olderFiles: AppFileMap | undefined,
  currentFiles: AppFileMap | undefined,
): AppFileDiffEntry[] {
  const older = olderFiles || {}
  const current = currentFiles || {}
  const paths = new Set<string>([
    ...Object.keys(older),
    ...Object.keys(current),
  ])
  const entries: AppFileDiffEntry[] = []
  for (const path of [...paths].sort()) {
    if (isPlanDocPath(path)) continue
    const hasOld = Object.prototype.hasOwnProperty.call(older, path)
    const hasCur = Object.prototype.hasOwnProperty.call(current, path)
    if (!hasOld && hasCur) {
      entries.push({
        path,
        status: 'added',
        addedLines: countLines(current[path] ?? ''),
        removedLines: 0,
      })
    } else if (hasOld && !hasCur) {
      entries.push({
        path,
        status: 'removed',
        addedLines: 0,
        removedLines: countLines(older[path] ?? ''),
      })
    } else if ((older[path] ?? '') !== (current[path] ?? '')) {
      const delta = lineDelta(older[path] ?? '', current[path] ?? '')
      entries.push({
        path,
        status: 'modified',
        addedLines: delta.added,
        removedLines: delta.removed,
      })
    }
  }
  return entries
}
