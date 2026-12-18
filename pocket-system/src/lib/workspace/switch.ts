import type { CloudAccount } from '../cloud/types.ts'
import { pickDurableVfs, resetDurableRuntime } from '../durableStore/runtime.ts'
import {
  ANONYMOUS_WORKSPACE_ID,
  cloudWorkspaceId,
  isE2eMockCloudAccountId,
  readAppliedWorkspaceId,
} from './id.ts'
import { transferToDesired } from './transfer.ts'

export type WorkspaceSwitchOpts = {
  reload?: () => void
  skipReload?: boolean
}

function defaultReload(): void {
  if (typeof location !== 'undefined' && typeof location.reload === 'function') {
    location.reload()
  }
}

async function applyWorkspace(targetId: string, opts?: WorkspaceSwitchOpts): Promise<void> {
  if (readAppliedWorkspaceId() === targetId) return
  const { vfs } = await pickDurableVfs()
  await transferToDesired(vfs, targetId)
  resetDurableRuntime()
  if (opts?.skipReload) return
  const reload = opts?.reload ?? defaultReload
  reload()
}

export async function applyWorkspaceAfterAccount(
  account: CloudAccount,
  opts?: WorkspaceSwitchOpts,
): Promise<void> {
  const id = account.id?.trim()
  if (!id) return
  // E2E mock must not bind / adopt a durable cloud_* leaf (see desiredWorkspaceId).
  if (isE2eMockCloudAccountId(id)) return
  await applyWorkspace(cloudWorkspaceId(id), opts)
}

export async function applyWorkspaceAfterLogout(
  opts?: WorkspaceSwitchOpts,
): Promise<void> {
  await applyWorkspace(ANONYMOUS_WORKSPACE_ID, opts)
}
