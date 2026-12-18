/**
 * Active Session Views menu-scoped conversation on the operator surface.
 * When peerOrigin is set, authority is the mine peer node (workspace host-rpc).
 * SV 对话席 must open VoiceChat with this scope — never the host chats list.
 */

import { spaceMenuLeafScope } from './spaceMenuScope.ts'
import type { PeerSpaceSurface } from '../mineBridge.ts'

export type SvChatScope = {
  scopeKey: string
  spacePath: string
  title?: string
  /** Mine peer origin — node hosts the coding session. */
  peerOrigin?: string
  spaceId?: string
  /** phone_host slot; default sepzok.workspace */
  workspaceSlot?: string
}

let scope: SvChatScope | null = null
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export function publishSvChatScope(next: SvChatScope | null): void {
  scope = next
  emit()
}

export function readSvChatScope(): SvChatScope | null {
  return scope
}

export function subscribeSvChatScope(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Publish leaf scope for a mine peer menu action (run + chat share this). */
export function publishSvChatScopeForPeerLeaf(input: {
  peerOrigin: string
  spaceId?: string | null
  spacePath: string | null | undefined
  actionId: string
  title?: string
  workspaceSlot?: string | null
}): boolean {
  const peerOrigin = String(input.peerOrigin || '').trim()
  const leaf = spaceMenuLeafScope({
    actionId: input.actionId,
    spacePath: input.spacePath,
    title: input.title,
  })
  if (!peerOrigin || leaf.ok === false) return false
  const slot = String(input.workspaceSlot || '').trim()
  publishSvChatScope({
    scopeKey: leaf.scopeKey,
    spacePath: leaf.spacePath,
    ...(leaf.title ? { title: leaf.title } : {}),
    peerOrigin,
    ...(input.spaceId ? { spaceId: String(input.spaceId).trim() } : {}),
    ...(slot ? { workspaceSlot: slot } : {}),
  })
  return true
}

/**
 * When switching 运行 → 对话, rebuild scope from the open peer surface if needed.
 * Returns false when neither published scope nor surface can form a node chat.
 */
export function ensureSvChatScopeFromPeerSurface(
  surface: PeerSpaceSurface | null,
): boolean {
  const cur = readSvChatScope()
  if (
    cur &&
    String(cur.peerOrigin || '').trim() &&
    String(cur.scopeKey || '').trim()
  ) {
    return true
  }
  if (!surface) return false
  return publishSvChatScopeForPeerLeaf({
    peerOrigin: surface.peerOrigin,
    spaceId: surface.spaceId,
    spacePath: surface.spacePath || cur?.spacePath,
    actionId: surface.actionId,
    title: surface.title,
    workspaceSlot: surface.slot,
  })
}
