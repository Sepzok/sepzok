/**
 * Phone Session Views menu → conversation bind keys (desktop-aligned).
 * Fail closed when spacePath is missing — never open a global chats list.
 */

export type SpaceMenuScopeOk = {
  ok: true
  scopeKey: string
  spacePath: string
  title?: string
}

export type SpaceMenuScopeErr = {
  ok: false
  reason: 'missing_space_path' | 'missing_ids'
}

export type SpaceMenuScopeResult = SpaceMenuScopeOk | SpaceMenuScopeErr

/** Leaf with actionId → sv:menu:{actionId} */
export function spaceMenuLeafScope(input: {
  actionId: string | null | undefined
  spacePath: string | null | undefined
  title?: string
}): SpaceMenuScopeResult {
  const actionId = (input.actionId || '').trim()
  const spacePath = (input.spacePath || '').trim()
  if (!actionId) return { ok: false, reason: 'missing_ids' }
  if (!spacePath) return { ok: false, reason: 'missing_space_path' }
  return {
    ok: true,
    scopeKey: `sv:menu:${actionId}`,
    spacePath,
    ...(input.title ? { title: input.title } : {}),
  }
}

/** Folder (no actionId) → sv:group:{spaceId}:{menuId} */
export function spaceMenuFolderScope(input: {
  spaceId: string | null | undefined
  menuId: string | null | undefined
  spacePath: string | null | undefined
  title?: string
}): SpaceMenuScopeResult {
  const spaceId = (input.spaceId || '').trim()
  const menuId = (input.menuId || '').trim()
  const spacePath = (input.spacePath || '').trim()
  if (!spaceId || !menuId) return { ok: false, reason: 'missing_ids' }
  if (!spacePath) return { ok: false, reason: 'missing_space_path' }
  return {
    ok: true,
    scopeKey: `sv:group:${spaceId}:${menuId}`,
    spacePath,
    ...(input.title ? { title: input.title } : {}),
  }
}

/**
 * Blank strip at a menu stack depth: parent folder scope, or root (`kind: 'voice'`) when the stack is empty. Root opens blank VoiceChat.
 */
export function spaceMenuParentScope(input: {
  menuStack: string[]
  spaceId: string | null | undefined
  spacePath: string | null | undefined
  /** Resolve parent folder title if needed. */
  parentTitle?: string
}):
  | { kind: 'voice' }
  | SpaceMenuScopeResult {
  if (input.menuStack.length === 0) return { kind: 'voice' }
  const parentId = input.menuStack[input.menuStack.length - 1]
  return spaceMenuFolderScope({
    spaceId: input.spaceId,
    menuId: parentId,
    spacePath: input.spacePath,
    title: input.parentTitle,
  })
}
