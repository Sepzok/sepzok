/** Open Sepzok → 我的 folder + mine admin tab. Set from plugin apply(). */

type OpenMineCloud = () => void

let openMineCloudImpl: OpenMineCloud | null = null

export function setMineCloudSurfaceOpener(fn: OpenMineCloud | null): void {
  openMineCloudImpl = fn
}

export function openMineCloudSurface(): void {
  openMineCloudImpl?.()
}
