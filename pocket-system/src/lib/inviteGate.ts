import { hostStorageGet, hostStorageRemove, hostStorageSet } from './hostStorage.ts'
/**
 * Invite gate local marker (邀请测试期).
 * settled = redeemed | skipped | already logged in.
 */
const STORAGE_KEY = 'sepzok.inviteGate.v1'

export type InviteGateState = 'redeemed' | 'skipped'

export function getInviteGateState(): InviteGateState | null {
  try {
    const v = hostStorageGet(STORAGE_KEY)
    if (v === 'redeemed' || v === 'skipped') return v
    return null
  } catch {
    return null
  }
}

export function setInviteGateState(state: InviteGateState): void {
  hostStorageSet(STORAGE_KEY, state)
}

export function clearInviteGateState(): void {
  hostStorageRemove(STORAGE_KEY)
}

export function isInviteGateSettled(): boolean {
  return getInviteGateState() != null
}
