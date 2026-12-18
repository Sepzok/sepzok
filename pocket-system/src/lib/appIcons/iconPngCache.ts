/**
 * Optional baked PNG cache (IDB) for non-seed / custom catalog icons.
 * Builtin seed icons paint from static `/app-icons/*.svg` and never enter the
 * cold-start path. Bake uses a Worker when explicitly scheduled (e.g. set_icon).
 */
import type { AppIcon, PocketApp } from '../../types'
import { isSeedIconMask } from './iconFile.ts'
import { rewriteHomeSnapshotIcons } from '../homeSnapshot.ts'
import {
  getIconPngDataUrl,
  ICON_PNG_PX,
  iconPngCacheKey,
  isStaleLookPngKey,
  seedIconPngDataUrl,
} from './listBitmap.ts'
import {
  launcherIconLookSignature,
  loadLauncherIconLook,
  type LauncherIconLook,
} from '../hostLauncherIconLook.ts'
import { renderAppIconPngBase64 } from './raster.ts'

export { ICON_PNG_PX }
export const ICON_PNG_MAX_CHARS = 80_000

const baking = new Map<string, Promise<void>>()

function isPngDataUrl(value: string): boolean {
  return (
    value.startsWith('data:image/png;base64,') &&
    value.length > 'data:image/png;base64,'.length &&
    value.length <= ICON_PNG_MAX_CHARS
  )
}

export function adoptIconPngDataUrl(icon: AppIcon, dataUrl: string): boolean {
  if (icon.kind !== 'catalog') return false
  const url = dataUrl.trim()
  if (!isPngDataUrl(url)) return false
  seedIconPngDataUrl(icon, url)
  return true
}

/** One IndexedDB transaction for the listed catalog icons. */
export async function hydrateAppIconPngs(
  apps: readonly (Pick<PocketApp, 'icon'> & { id?: string })[],
  onlyIds?: ReadonlySet<string>,
): Promise<void> {
  const icons: AppIcon[] = []
  const keys: string[] = []
  const seen = new Set<string>()
  for (const app of apps) {
    if (onlyIds && (!app.id || !onlyIds.has(app.id))) continue
    const icon = app.icon
    if (!icon || icon.kind !== 'catalog') continue
    if (getIconPngDataUrl(icon)) continue
    const key = iconPngCacheKey(icon)
    if (seen.has(key)) continue
    seen.add(key)
    keys.push(key)
    icons.push(icon)
  }
  if (keys.length === 0) return
  try {
    const { getCachedIconPngRows } = await import('../db.ts')
    const rows = await getCachedIconPngRows(keys)
    const byKey = new Map(icons.map((icon) => [iconPngCacheKey(icon), icon]))
    for (const row of rows) {
      if (!row.png || !isPngDataUrl(row.png)) continue
      const icon = byKey.get(row.key)
      if (icon) seedIconPngDataUrl(icon, row.png)
    }
  } catch {
    /* private mode / tests */
  }
}

/** A previous bake can finish after a newer look has already reached IndexedDB. */
export function createIconPngPruner(
  deleteRows: (predicate: (key: string) => boolean) => Promise<number>,
  readLook = loadLauncherIconLook,
) {
  let lastSignature: string | undefined
  return async (look: LauncherIconLook): Promise<void> => {
    const sig = launcherIconLookSignature(look)
    const current = () => launcherIconLookSignature(readLook()) === sig
    if (lastSignature === sig || !current()) return
    lastSignature = sig
    try {
      // The transaction can be queued while the user moves the slider again.
      await deleteRows((key) => isStaleLookPngKey(key, look) && current())
    } catch {
      if (lastSignature === sig) lastSignature = undefined
    }
  }
}

const pruneStaleLookRows = createIconPngPruner(async (predicate) => {
  const { deleteCachedIconPngRowsWhere } = await import('../db.ts')
  return deleteCachedIconPngRowsWhere(predicate)
})

async function persistIconPng(
  icon: AppIcon,
  dataUrl: string,
  look: LauncherIconLook,
): Promise<void> {
  try {
    const { putCachedIconPngRow } = await import('../db.ts')
    await putCachedIconPngRow({
      key: iconPngCacheKey(icon, look),
      png: dataUrl,
      updatedAt: Date.now(),
    })
  } catch {
    /* private mode / tests */
  }
}

async function bakeIconPng(icon: AppIcon): Promise<void> {
  if (icon.kind !== 'catalog') return
  if (isSeedIconMask(icon)) return
  const look = loadLauncherIconLook()
  const key = iconPngCacheKey(icon, look)
  if (getIconPngDataUrl(icon)) return
  const pending = baking.get(key)
  if (pending) {
    await pending
    return
  }
  const job = (async () => {
    try {
      const { getCachedIconPngRows } = await import('../db.ts')
      const rows = await getCachedIconPngRows([key])
      const fromDb = rows[0]?.png
      if (fromDb && isPngDataUrl(fromDb)) {
        seedIconPngDataUrl(icon, fromDb, look)
        rewriteHomeSnapshotIcons()
        return
      }
      const raw = await renderAppIconPngBase64(icon, ICON_PNG_PX, {
        glyphScale: look.glyphScale,
        strokeWidth: look.strokeWidth,
      })
      if (!raw || launcherIconLookSignature(look) !== launcherIconLookSignature()) return
      const dataUrl = `data:image/png;base64,${raw}`
      if (!isPngDataUrl(dataUrl)) return
      seedIconPngDataUrl(icon, dataUrl, look)
      await persistIconPng(icon, dataUrl, look)
      void pruneStaleLookRows(look)
      rewriteHomeSnapshotIcons()
    } catch {
      /* private mode / tests */
    }
  })()
  baking.set(key, job)
  try {
    await job
  } finally {
    baking.delete(key)
  }
}

/** set_icon and first display miss — not the host idle lane. */
export function scheduleIconPngBake(icon: AppIcon | null | undefined): void {
  if (!icon || icon.kind !== 'catalog') return
  if (isSeedIconMask(icon)) return
  if (getIconPngDataUrl(icon)) return
  void bakeIconPng(icon)
}

/** Resolve once memory has a PNG, or bake finished without one. */
export function whenIconPngReady(icon: AppIcon): Promise<string | null> {
  const hit = getIconPngDataUrl(icon)
  if (hit) return Promise.resolve(hit)
  if (isSeedIconMask(icon)) return Promise.resolve(null)
  return bakeIconPng(icon).then(() => getIconPngDataUrl(icon) ?? null)
}
