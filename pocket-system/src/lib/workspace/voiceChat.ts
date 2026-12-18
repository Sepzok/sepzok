import { joinRel } from '../durableStore/paths.ts'
import { readJson, writeJsonAtomic } from '../durableStore/vfs.ts'
import type { Vfs } from '../durableStore/vfs.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
import {
  blankVoiceChatLive,
  invalidateVoiceChatStore,
} from '../voiceChat/store.ts'
import { abortVoiceChatTalkForSessionChange } from '../voiceChat/talk.ts'
import { workspaceDir } from './id.ts'

/**
 * Live localStorage keys for home voice chat (must match store.ts).
 * Listed here as literals so this module does not pull store constants at
 * init time (avoids circular TDZ with talk / UI bridges).
 */
export const WORKSPACE_VOICE_CHAT_KEYS = [
  'sepzok.voice.chat',
  'sepzok.voice.chat.archive',
  'sepzok.voice.chat.carry',
] as const

export type WorkspaceVoiceChat = Partial<Record<string, string>>

export function voiceChatPath(workspaceId: string): string {
  return joinRel(workspaceDir(workspaceId), 'voice-chat.json')
}

function lsGet(key: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null
    return hostStorageGet(key)
  } catch {
    return null
  }
}

function lsSet(key: string, value: string): void {
  try {
    if (typeof localStorage === 'undefined') return
    hostStorageSet(key, value)
  } catch {
    /* ignore */
  }
}

function lsRemove(key: string): void {
  try {
    if (typeof localStorage === 'undefined') return
    hostStorageRemove(key)
  } catch {
    /* ignore */
  }
}

export function snapshotLiveVoiceChat(): WorkspaceVoiceChat {
  const out: WorkspaceVoiceChat = {}
  for (const key of WORKSPACE_VOICE_CHAT_KEYS) {
    const value = lsGet(key)
    if (value != null) out[key] = value
  }
  return out
}

export function applyLiveVoiceChat(stored: WorkspaceVoiceChat | null): void {
  const next = stored || {}
  for (const key of WORKSPACE_VOICE_CHAT_KEYS) {
    const value = next[key]
    if (typeof value === 'string') lsSet(key, value)
    else lsRemove(key)
  }
}

/** Drop live thread and in-flight talk for a workspace switch. */
export function resetVoiceChatSessionSurfaces(): void {
  // Abort first so an in-flight reply cannot append after blank.
  abortVoiceChatTalkForSessionChange()
  blankVoiceChatLive()
}

export async function parkVoiceChat(
  root: Vfs,
  workspaceId: string,
  snapshot: WorkspaceVoiceChat = snapshotLiveVoiceChat(),
): Promise<void> {
  await writeJsonAtomic(root, voiceChatPath(workspaceId), snapshot)
}

export async function restoreVoiceChat(root: Vfs, workspaceId: string): Promise<void> {
  const stored = await readJson<WorkspaceVoiceChat>(root, voiceChatPath(workspaceId))
  applyLiveVoiceChat(stored)
  invalidateVoiceChatStore()
}

export async function copyVoiceChat(
  root: Vfs,
  fromId: string,
  toId: string,
): Promise<void> {
  const stored = await readJson<WorkspaceVoiceChat>(root, voiceChatPath(fromId))
  await writeJsonAtomic(root, voiceChatPath(toId), stored || {})
}
