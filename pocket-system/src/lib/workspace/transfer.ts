import type { Vfs } from '../durableStore/vfs.ts'
import { parkChrome, restoreChrome, copyChrome, chromePath } from './chrome.ts'
import {
  ANONYMOUS_WORKSPACE_ID,
  assertWorkspaceId,
  isBoundCloudWorkspace,
  isCloudWorkspaceId,
  markBoundCloudWorkspace,
  readAppliedWorkspaceId,
} from './id.ts'
import { adoptAnonymousIfNeeded, persistApplied } from './migrate.ts'
import { clearNativeWorkspaceNotify } from './notify.ts'
import {
  copyParkedSecrets,
  parkLiveSecrets,
  restoreLiveSecrets,
} from './secrets.ts'
import { clearHostChatDraft } from '../mobile/hostChatDraft.ts'
import { clearHostChatPendingSend } from '../mobile/hostChatComposerBridge.ts'
import {
  blankHomeSnapshotLive,
  copyHomeSnapshot,
  homeSnapshotPath,
  parkHomeSnapshot,
  restoreHomeSnapshot,
  snapshotLiveHomeSnapshot,
} from './homeSnapshot.ts'
import { snapshotLightAppGrantsLive } from '../capability/lightAppGrants.ts'
import {
  copyLightAppGrants,
  lightAppGrantsPath,
  parkLightAppGrants,
  restoreLightAppGrants,
} from './lightAppGrants.ts'
import { emitWorkspaceLiveApplied } from './liveApplied.ts'
import {
  applyRestoredSkinChrome,
  resetAccountScopedSessionSurfaces,
} from './sessionSurfaces.ts'
import {
  copyVoiceChat,
  parkVoiceChat,
  resetVoiceChatSessionSurfaces,
  restoreVoiceChat,
  snapshotLiveVoiceChat,
  voiceChatPath,
} from './voiceChat.ts'

export async function transferWorkspace(
  root: Vfs,
  fromId: string,
  toId: string,
): Promise<void> {
  const from = assertWorkspaceId(fromId)
  const to = assertWorkspaceId(toId)
  if (from === to) {
    await persistApplied(root, to, isBoundCloudWorkspace())
    return
  }
  // Snapshot + blank account-scoped live state before any await so the
  // previous account cannot keep painting while chrome/VFS park runs.
  const voiceSnap = snapshotLiveVoiceChat()
  const homeSnap = snapshotLiveHomeSnapshot()
  const grantsSnap = snapshotLightAppGrantsLive()
  resetVoiceChatSessionSurfaces()
  clearHostChatDraft()
  clearHostChatPendingSend()
  blankHomeSnapshotLive()
  resetAccountScopedSessionSurfaces()
  await parkChrome(root, from)
  await parkVoiceChat(root, from, voiceSnap)
  await parkHomeSnapshot(root, from, homeSnap)
  await parkLightAppGrants(root, from, grantsSnap)
  parkLiveSecrets(from)
  const firstCloud = isCloudWorkspaceId(to) && !isBoundCloudWorkspace()
  if (firstCloud) {
    const adopted = await adoptAnonymousIfNeeded(root, to)
    if (adopted) {
      copyParkedSecrets(from, to)
    } else {
      if (!(await root.exists(chromePath(to)))) {
        await copyChrome(root, from, to)
        copyParkedSecrets(from, to)
      }
      if (!(await root.exists(voiceChatPath(to)))) {
        await copyVoiceChat(root, from, to)
      }
      if (!(await root.exists(homeSnapshotPath(to)))) {
        await copyHomeSnapshot(root, from, to)
      }
      if (!(await root.exists(lightAppGrantsPath(to)))) {
        await copyLightAppGrants(root, from, to)
      }
    }
    markBoundCloudWorkspace()
  }
  await restoreChrome(root, to)
  applyRestoredSkinChrome()
  await restoreVoiceChat(root, to)
  await restoreHomeSnapshot(root, to)
  await restoreLightAppGrants(root, to)
  restoreLiveSecrets(to)
  await persistApplied(root, to, isBoundCloudWorkspace())
  await clearNativeWorkspaceNotify()
  emitWorkspaceLiveApplied()
}

export async function transferToDesired(
  root: Vfs,
  desiredId: string,
): Promise<string> {
  const from = readAppliedWorkspaceId()
  const to = assertWorkspaceId(desiredId)
  await transferWorkspace(root, from, to)
  return to
}

export { ANONYMOUS_WORKSPACE_ID }
