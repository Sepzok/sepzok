import { getBuiltinAssetKitCatalog } from './active.ts'
import {
  isHostedAssetKitWorkspacePath,
  normalizeAssetKitWorkspacePath,
} from './hosted.ts'

/**
 * Official sepzap-asset-kit workspace files. Agent must use
 * ensure_asset_module — write_file / edit_file / delete_file are rejected
 * (syntax-gate parse of multi-MB data-URL modules hangs Studio).
 */
export function isProtectedAssetKitWorkspacePath(path: string): boolean {
  const norm = normalizeAssetKitWorkspacePath(path)
  if (!norm) return false
  if (isHostedAssetKitWorkspacePath(norm)) return true
  return getBuiltinAssetKitCatalog().modules.some(
    (m) => m.workspacePath === norm,
  )
}

export function protectedAssetKitWriteError(
  path: string,
  action: 'write' | 'edit' | 'delete',
): string {
  const verb =
    action === 'write' ? '写入' : action === 'edit' ? '编辑' : '删除'
  return (
    `不能${verb}官方素材包 ${path}。请用 ensure_asset_module 写入或更新，` +
    '勿 write_file / edit_file / delete_file。'
  )
}
