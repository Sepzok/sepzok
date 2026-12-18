import { getBuiltinAssetKitPack, isLocalCatalog } from './builtin.ts'
import { readLocalModule } from './local.ts'
import type { AppFileMap } from '../../types.ts'
import { getActiveAssetKitCatalog } from './active.ts'
import { ensureModuleScriptInHtml } from './ensureHtml.ts'
import { isExternalAssetKitWorkspacePath } from './hosted.ts'
import { getModuleMeta } from './merge.ts'
import { canUseOnDeviceAssetKit } from './ondevice.ts'
import { formatAssetKitStub, isAssetKitStub } from './stub.ts'
import { syncAssetKitFromCloud } from './sync.ts'
import type { AssetKitModuleMeta } from './types.ts'
import { isWebglCoreOnDeviceModuleId } from './webglCorePack.ts'

export interface EnsureAssetModuleResult {
  id: string
  workspacePath: string
  bytes: number
  sha256: string
  source: 'remote' | 'builtin' | 'workspace'
  written: boolean
  htmlPath: string
  htmlPatched: boolean
  /** Body before this call replaced it. Set when written. */
  previousBody?: string | null
  /** HTML before the script tag was inserted. Set when htmlPatched. */
  previousHtml?: string | null
}

/**
 * Ensure the kit path exists as a short stub and HTML loads it before main.js.
 * Preview fetches the body from hosting / on-device URL — never copy the
 * module JS into workspace.files (WebView heap).
 */
export async function ensureWorkspaceAssetModule(
  files: AppFileMap,
  moduleId: string,
  options?: {
    /** Attempt cloud catalog sync before resolve (best-effort). */
    preferCloud?: boolean
    /** Overwrite workspace even if a stub is already set. */
    overwrite?: boolean
  },
): Promise<EnsureAssetModuleResult> {
  const id = moduleId.trim()
  if (!id) throw new Error('ensure_asset_module: id 必填')

  const local = getBuiltinAssetKitPack().catalog
  if (isLocalCatalog(local)) {
    const meta = getModuleMeta(local, id)
    const previous = files[meta.workspacePath]
    const written = !previous || isAssetKitStub(previous) || !!options?.overwrite
    const body = written ? (await readLocalModule(meta)).body : previous
    const html = ensureModuleScriptInHtml(files, meta.workspacePath)
    if (written) files[meta.workspacePath] = body!
    return { id, workspacePath: meta.workspacePath, bytes: meta.bytes, sha256: meta.sha256, source: written ? 'builtin' : 'workspace',
      written, previousBody: written ? previous ?? null : undefined, htmlPath: html.htmlPath, htmlPatched: html.patched, previousHtml: html.patched ? html.previous : null }
  }

  const useNativeCore =
    isWebglCoreOnDeviceModuleId(id) && canUseOnDeviceAssetKit()

  if (options?.preferCloud && !useNativeCore) {
    await syncAssetKitFromCloud()
  }

  let catalog = await getActiveAssetKitCatalog()
  let meta: AssetKitModuleMeta
  try {
    meta = getModuleMeta(catalog, id)
  } catch (err) {
    throw err instanceof Error
      ? err
      : new Error(`未知 asset-kit 模块：${id}`)
  }

  const cloudOnly = meta.builtin === false

  if (cloudOnly && !options?.preferCloud && !useNativeCore) {
    try {
      await syncAssetKitFromCloud()
      catalog = await getActiveAssetKitCatalog()
      meta = getModuleMeta(catalog, id)
    } catch {
      /* catalog meta in SPA is enough to write a stub */
    }
  }

  if (!isExternalAssetKitWorkspacePath(meta.workspacePath)) {
    throw new Error(
      `ensure_asset_module: ${id} 没有托管地址，不能写入工作区字符串`,
    )
  }

  const stub = formatAssetKitStub({
    id: meta.id,
    sha256: meta.sha256,
    bytes: meta.bytes,
  })
  const existing = files[meta.workspacePath]
  const previousBody = typeof existing === 'string' ? existing : null
  let written = false
  let source: EnsureAssetModuleResult['source'] = 'workspace'

  if (
    typeof existing === 'string' &&
    existing.length > 0 &&
    isAssetKitStub(existing) &&
    !options?.overwrite
  ) {
    source = 'workspace'
    written = false
  } else {
    files[meta.workspacePath] = stub
    written = true
    source = meta.builtin ? 'builtin' : 'remote'
  }

  const html = ensureModuleScriptInHtml(files, meta.workspacePath)

  return {
    id: meta.id,
    workspacePath: meta.workspacePath,
    bytes: meta.bytes,
    sha256: meta.sha256,
    source,
    written,
    htmlPath: html.htmlPath,
    htmlPatched: html.patched,
    previousBody: written ? previousBody : null,
    previousHtml: html.patched ? html.previous : null,
  }
}

export async function listAssetKitModules(): Promise<AssetKitModuleMeta[]> {
  const catalog = await getActiveAssetKitCatalog()
  return catalog.modules.map((m) => ({ ...m }))
}
