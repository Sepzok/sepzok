import type { PointsAccount } from './pointsAccount.ts'

export function effectivePointsAccount(
  initial: PointsAccount | null,
  refreshed: { account: PointsAccount | null } | null,
): PointsAccount | null {
  return refreshed ? refreshed.account : initial
}

export type ResumeStore = {
  peek: () => boolean
  clear: () => void
}

export function consumeResume(store: ResumeStore, loggedIn: boolean): boolean {
  const pending = store.peek()
  store.clear()
  return pending && loggedIn
}