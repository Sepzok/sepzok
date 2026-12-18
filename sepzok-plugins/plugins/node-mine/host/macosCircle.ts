/**
 * Mine-circle filter for the Mac Node stand-in.
 * Strangers see packages marked linked-only. Mine peers see packages the share scope allows.
 */
import { mayExportAppRecords } from '../web/mineDevices/mineShareScope.ts'
import {
  isMinePeerOrigin,
  setMinePeerOriginTestOverride,
} from '../web/mineDevices/peerSync.ts'

export type MacosCircleAuth =
  | { role: 'owner'; peerOrigin: null }
  | { role: 'pair'; peerOrigin: string | null }

export type MacosCircleMount = {
  onStorageSet: ((packageKey: string) => void) | null
}

export type MacosMineGate = {
  markLinkedOnlyPackage(packageKey: string): void
  allowStorageForAuth(auth: MacosCircleAuth, packageKey: string): boolean
  close(): void
}

export function install(
  host: MacosCircleMount,
  env: { E2E_MINE_PEER_ORIGINS?: string } = {},
): MacosMineGate {
  const linkedOnlyPackages = new Set<string>()
  const origins = String(env.E2E_MINE_PEER_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  if (origins.length > 0) setMinePeerOriginTestOverride(origins)

  function markLinkedOnlyPackage(packageKey: string): void {
    const pk = String(packageKey || '').trim()
    if (pk) linkedOnlyPackages.add(pk)
  }

  /**
   * Pair tokens — same gate as product hostSync / share scope:
   * mine peers see mine-exportable rows; strangers see linked-only rows.
   * `linkedOnlyPackages` stands in for share mode `none` when Node has no localStorage.
   */
  function allowStorageForAuth(auth: MacosCircleAuth, packageKey: string): boolean {
    if (auth.role === 'owner') return true
    const pk = String(packageKey || '').trim()
    if (!pk) return false
    const minePeer = auth.peerOrigin != null && isMinePeerOrigin(auth.peerOrigin)
    const linkedOnly = linkedOnlyPackages.has(pk)
    if (minePeer) {
      if (linkedOnly) return false
      return mayExportAppRecords(pk)
    }
    return linkedOnly
  }

  host.onStorageSet = markLinkedOnlyPackage
  return {
    markLinkedOnlyPackage,
    allowStorageForAuth,
    close() {
      if (host.onStorageSet === markLinkedOnlyPackage) host.onStorageSet = null
      if (origins.length > 0) setMinePeerOriginTestOverride(null)
    },
  }
}
