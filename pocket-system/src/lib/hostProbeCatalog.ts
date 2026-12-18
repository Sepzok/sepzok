/**
 * DEV / CDP catalog seed / purge / listApps timing for hostProbe.
 */
import {
  CATALOG_SCALE_DEFAULT_N,
  CATALOG_SCALE_SEED_PREFIX,
  coldSwipeableMs,
  countBootListApps,
  isCatalogScalePerfSeedId,
  judgeCatalogScalePerf,
  listsReadyAfterDockMs,
  readVirtualHostListFromDocument,
  summarizeListAppsTrace,
  type CatalogScaleNavSample,
  type CatalogScalePerfJudgement,
} from './diagnostics/catalogScalePerf.ts'
import { getHostLoadTrace } from './diagnostics/hostLoadTrace.ts'
import { deleteApp, listApps, putApp } from './db.ts'

function nowPerf(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now()
}

export async function hostProbeSeedCatalog(
  count = CATALOG_SCALE_DEFAULT_N,
): Promise<{ added: number; total: number }> {
  const n = Math.max(
    0,
    Math.min(500, Math.floor(Number(count) || CATALOG_SCALE_DEFAULT_N)),
  )
  const existingApps = await listApps()
  const existing = new Map(existingApps.map((app) => [app.id, app]))
  const now = Date.now()
  let added = 0
  for (let i = 0; i < n; i += 1) {
    const id = `${CATALOG_SCALE_SEED_PREFIX}${String(i).padStart(3, '0')}`
    const prev = existing.get(id)
    if (prev) {
      // Keep packageKey === id so share picker / sync / findAppByPackageKey agree.
      if (String(prev.packageKey || '').trim() !== id) {
        await putApp({ ...prev, packageKey: id })
      }
      continue
    }
    await putApp({
      id,
      name: `对话应用${i}`,
      description: '性能测试应用',
      // Stamp packageKey so mine sync allowlist matches share-picker key.
      packageKey: id,
      files: { 'index.html': '<!doctype html><title>perf</title>' },
      entry: 'index.html',
      messages: [],
      createdAt: now - (n - i) * 1000,
      updatedAt: now - (n - i) * 1000,
      role: 'app',
      conversation: {
        preview: `这是第${i}条对话预览内容`,
        at: now - (n - i) * 1000,
      },
    })
    existing.set(id, {
      id,
      name: `对话应用${i}`,
      packageKey: id,
    } as (typeof existingApps)[number])
    added += 1
  }
  return { added, total: existing.size }
}

/** Remove apps seeded by hostProbeSeedCatalog. */
export async function hostProbePurgePerfCatalog(): Promise<{
  removed: number
  total: number
}> {
  const apps = await listApps()
  let removed = 0
  for (const app of apps) {
    if (!isCatalogScalePerfSeedId(app.id)) continue
    await deleteApp(app.id)
    removed += 1
  }
  const total = (await listApps()).length
  return { removed, total }
}

/** Time a fresh listApps() call (bridge + JS). */
export async function hostProbeMeasureListApps(): Promise<{
  ms: number
  n: number
}> {
  const t0 = nowPerf()
  const apps = await listApps()
  return { ms: nowPerf() - t0, n: apps.length }
}

/**
 * Snapshot + soft budgets for ≥~100-app catalog (list_apps + chats virtualization).
 * Pass measure:true to time a fresh listApps before judging.
 */
export async function hostProbeCatalogPerf(opts?: {
  requireVirtual?: boolean
  /** Default true: time a fresh listApps() for the warm budget. */
  measure?: boolean
  nav?: CatalogScaleNavSample | null
  chatsOpenMs?: number | null
  /** Capture right after cold boot — load-trace ring may rotate later. */
  coldSwipeableMs?: number | null
  listsReadyAfterDockMs?: number | null
}): Promise<CatalogScalePerfJudgement> {
  const shouldMeasure = opts?.measure !== false
  const t0 = shouldMeasure ? nowPerf() : 0
  const apps = await listApps()
  const listAppsFreshMs = shouldMeasure ? nowPerf() - t0 : null
  const trace = getHostLoadTrace()
  const virtual =
    typeof document !== 'undefined'
      ? readVirtualHostListFromDocument(document)
      : null
  const titleEl =
    typeof document !== 'undefined'
      ? document.querySelector('.host-page-title, .library-page-title, h1')
      : null
  return judgeCatalogScalePerf({
    requireVirtual: opts?.requireVirtual === true,
    snapshot: {
      appCount: apps.length,
      perfSeedCount: apps.filter((a) => isCatalogScalePerfSeedId(a.id)).length,
      listAppsFreshMs,
      listAppsTrace: summarizeListAppsTrace(trace),
      listsReadyAfterDockMs:
        opts?.listsReadyAfterDockMs ?? listsReadyAfterDockMs(trace),
      bootListAppsCount: countBootListApps(trace),
      virtual,
      surfaceTitle: titleEl?.textContent?.trim() || null,
      chatsOpenMs: opts?.chatsOpenMs ?? null,
      coldSwipeableMs: opts?.coldSwipeableMs ?? coldSwipeableMs(trace),
      nav: opts?.nav ?? null,
    },
  })
}

