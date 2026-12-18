/**
 * Desktop phone Edit → open「我的」3栏 and select a light app.
 * Pending id is consumed by SepzokScopeView after activateFolder.
 */

type MineSelectApp = { appId: string; title: string }

type OpenMineSelectApp = (appId: string, title: string) => void

let openImpl: OpenMineSelectApp | null = null
let pending: MineSelectApp | null = null

export function setMineSelectAppOpener(fn: OpenMineSelectApp | null): void {
  openImpl = fn
}

export function requestMineSelectApp(appId: string, title = ''): void {
  const id = String(appId || '').trim()
  if (!id) return
  pending = { appId: id, title: String(title || '').trim() }
  openImpl?.(pending.appId, pending.title)
}

export function takePendingMineSelectApp(): MineSelectApp | null {
  const next = pending
  pending = null
  return next
}
