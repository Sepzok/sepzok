/**
 * Space-home「进入创作页」→ 打开我的范围列表。
 * 有选中应用：enterCreateStudio；没有：错误由 SepzokScopeView 消费，不画在空间首页。
 */
import { enterCreateStudio } from './enterCreateStudio.ts'

type OpenMineScope = () => void

let openMineScope: OpenMineScope | null = null
let pendingNeedAppError = false
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

export function setCreateSeatMineOpener(fn: OpenMineScope | null): void {
  openMineScope = fn
}

export function subscribeCreateSeatRequest(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** True once when menu asked to create without an app; ScopeView shows the error. */
export function consumeNeedAppForCreateError(): boolean {
  if (!pendingNeedAppError) return false
  pendingNeedAppError = false
  return true
}

/**
 * Menu / host surface entry for create seat.
 * With appId: occupy main guest Studio (and open 我的 so the seat segment is visible).
 * Without: open 我的 and leave a need-app error for the scope list.
 */
export function requestCreateSeatFromMenu(appId?: string | null): void {
  const id = String(appId || '').trim()
  if (id) {
    pendingNeedAppError = false
    enterCreateStudio(id)
    openMineScope?.()
    emit()
    return
  }
  pendingNeedAppError = true
  openMineScope?.()
  emit()
}

export function resetCreateSeatRequestForTests(): void {
  pendingNeedAppError = false
  openMineScope = null
  listeners.clear()
}
