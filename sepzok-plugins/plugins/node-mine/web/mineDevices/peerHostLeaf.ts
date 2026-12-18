import type { PeerHostLeafIntent } from '../../../../src/lib/mineBridge.ts'
export type { PeerHostLeafIntent } from '../../../../src/lib/mineBridge.ts'
/**
 * Space-menu leaves whose view modes are Sepzok host chrome (not a peer webpage).
 * Phone opens them locally instead of an empty 运行席.
 */



const BY_ACTION: Record<string, PeerHostLeafIntent['kind']> = {
  'sepzok.action_phone': 'home',
  'sepzok.action_enter_studio': 'create',
  'sepzok.action_discover': 'discover',
  'sepzok.action_settings': 'settings',
  // Desktop / node chrome has no separate phone page — stay on home.
  'sepzok.action_desktop': 'home',
  'sepzok.action_node': 'home',
}

const BY_VIEW_MODE: Record<string, PeerHostLeafIntent['kind']> = {
  'sepzok-phone': 'home',
  'sepzok-studio': 'create',
  'sepzok-discover': 'discover',
  'sepzok-settings': 'settings',
  'sepzok-desktop': 'home',
  'sepzok-node': 'home',
}

export function resolvePeerHostLeaf(opts: {
  actionId: string
  viewMode?: string | null
}): PeerHostLeafIntent | null {
  const actionId = String(opts.actionId || '').trim()
  const viewMode = String(opts.viewMode || '')
    .trim()
    .toLowerCase()
  const fromAction = BY_ACTION[actionId]
  if (fromAction) return { kind: fromAction }
  const fromMode = BY_VIEW_MODE[viewMode]
  if (fromMode) return { kind: fromMode }
  return null
}
