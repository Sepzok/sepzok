import type { PocketApp } from '../../types.ts'
import { isAppConversation } from '../library/conversationMeta.ts'

export type LiveDraftStub = {
  id: string
  name: string
  icon?: PocketApp['icon']
}

/**
 * Row belongs on the chats list. Preview text may still be empty (cold snapshot
 * / deferred hydrate) — title and icon must still show.
 */
function hasConversation(app: Pick<PocketApp, 'messages' | 'conversation' | 'id'>): boolean {
  if (isAppConversation(app.conversation)) return true
  return Array.isArray(app.messages) && app.messages.length > 0
}

/** Apps that have a create conversation (catalog marker, messages, or a live draft). */
export function isManageConversation(
  app: Pick<PocketApp, 'messages' | 'conversation' | 'id'>,
  draftId?: string | null,
): boolean {
  if (draftId && app.id === draftId) return true
  return hasConversation(app)
}

/** Prepend a live draft that is not yet in the app list. */
export function appsWithLiveDraft(
  apps: readonly PocketApp[],
  draft: LiveDraftStub | null | undefined,
): PocketApp[] {
  if (!draft) return [...apps]
  if (apps.some((app) => app.id === draft.id)) return [...apps]
  return [
    {
      id: draft.id,
      name: draft.name,
      description: '',
      files: {},
      entry: '',
      messages: [],
      createdAt: 0,
      updatedAt: 0,
      icon: draft.icon,
    },
    ...apps,
  ]
}

export function filterManageConversations(
  apps: readonly PocketApp[],
  draftId?: string | null,
): PocketApp[] {
  return apps
    .filter((app) => isManageConversation(app, draftId))
    .sort((a, b) => {
      if (draftId) {
        if (a.id === draftId) return -1
        if (b.id === draftId) return 1
      }
      const atA = a.conversation?.at || a.updatedAt
      const atB = b.conversation?.at || b.updatedAt
      return atB - atA
    })
}

/** Default chats list hides deleted-app rows; the deleted entry shows only those. */
export function chatsListApps(input: {
  active: readonly PocketApp[]
  archived: readonly PocketApp[]
  showDeleted: boolean
  draft?: LiveDraftStub | null
}): PocketApp[] {
  if (input.showDeleted) {
    return filterManageConversations(input.archived)
  }
  return filterManageConversations(
    appsWithLiveDraft(input.active, input.draft ?? null),
    input.draft?.id,
  )
}
