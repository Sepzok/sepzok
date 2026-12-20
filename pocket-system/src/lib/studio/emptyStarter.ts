import { RECORDS_V2_JS, STARTER_RECORDS_JS } from '../durableStore/starterRecords.ts'
import type { AppFileMap, PocketApp } from '../../types'
import { isVoxelWorldApp } from '../voxel/identity.ts'
import { voxelWorldBuildGateMessage } from '../voxel/overlayContract.ts'
import { OFFICIAL_HARNESS_IDS, isMinicpm2bPackId, isMinicpmFamilyPackId } from '../agent/harnessPacks/types.ts'
import {
  htmlReferencesSiblingScript,
  htmlReferencesSiblingStyles,
} from '../agent/minicpmStandaloneHtml.ts'
import { isPlanFileKey } from './planFiles.ts'

/** Marker on the prefab empty `index.html` from `createEmptyApp`. */
export const EMPTY_STARTER_ATTR = 'data-pocket-empty-starter'

/** Legacy empty `main.js` from `createEmptyApp` (apps created before the HTML marker). */
export const EMPTY_STARTER_JS_NEEDLE = "console.log('Sepzok app ready'"
/** Pre-Sepzok blank main.js marker; still counts as empty starter. */
export const EMPTY_STARTER_JS_NEEDLE_LEGACY = "console.log('Sepzok app ready'"

/** Prefab `styles.css` from `buildEmptyApp`. Exact match only. */
export const EMPTY_STARTER_CSS =
  ':root{--vvh:100dvh;--vv-offset-top:0px}*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;background:#0f1412;color:#e8f0eb;min-height:var(--vvh,100dvh)}main{padding:24px 24px calc(24px + env(safe-area-inset-bottom,0px));max-width:40rem}h1{font-size:1.4rem;margin:0 0 8px}p{opacity:.8;line-height:1.5}'

const STARTER_KEYS = new Set(['index.html', 'styles.css', 'main.js'])
const PAGE_STARTER_KEYS = new Set([
  'index.html',
  'index.md',
  'page.data.json',
  'page.theme.json',
])

/** Prefab body is only a title + hint. Real apps add structure and drop this. */
const STUB_MAIN =
  /<main\b[^>]*\bid=["']app["'][^>]*>\s*<h1>[^<]*<\/h1>\s*<p>[^<]*<\/p>\s*<\/main>/i

function isStarterFileKey(key: string): boolean {
  return STARTER_KEYS.has(key) || key.startsWith('shared/') || isPlanFileKey(key)
}

export function isEmptyStarterHtml(html: string): boolean {
  return STUB_MAIN.test(html)
}

export function isEmptyStarterFile(path: string, body: string): boolean {
  const text = body || ''
  if (path === 'index.html') {
    return !text.trim() || text.includes(EMPTY_STARTER_ATTR) || isEmptyStarterHtml(text)
  }
  if (path === 'main.js') {
    return !text.trim() || text.includes(EMPTY_STARTER_JS_NEEDLE) || text.includes(EMPTY_STARTER_JS_NEEDLE_LEGACY)
  }
  if (path === 'styles.css') {
    return !text.trim() || text.trim() === EMPTY_STARTER_CSS
  }
  return false
}

/** edit_file on prefab starter → steer to write_file (full first version). */
export function emptyStarterEditRejectMessage(
  path: string,
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string {
  return locale === 'en'
    ? `${path} is still the blank starter. Use write_file to write the full file (unread overwrite is allowed on starter). Do not edit_file the stub.`
    : `${path} 仍是空白起始文件。请用 write_file 写出完整内容（起始文件可不经 read 覆盖）。不要用 edit_file 改桩代码。`
}

/** Prefab starter files may be replaced without a prior read, on every pack. */
export function allowsUnreadStarterOverwrite(
  _harnessPackId: string | undefined,
  path: string,
  currentBody: string,
): boolean {
  return isEmptyStarterFile(path, currentBody)
}

function siblingAssetIncompleteMessage(
  files: AppFileMap | null | undefined,
  locale: 'zh-CN' | 'en',
  kind: 'preview' | 'finish',
): string | null {
  if (!files) return null
  const html = files['index.html']
  if (typeof html !== 'string') return null
  const css = typeof files['styles.css'] === 'string' ? files['styles.css'] : ''
  const js = typeof files['main.js'] === 'string' ? files['main.js'] : ''
  const needCss = htmlReferencesSiblingStyles(html) && isEmptyStarterFile('styles.css', css)
  const needJs = htmlReferencesSiblingScript(html) && isEmptyStarterFile('main.js', js)
  if (!needCss && !needJs) return null
  if (kind === 'finish') {
    return locale === 'en'
      ? 'The page links ./styles.css / ./main.js. write_file those files first (not the blank starter), then check_preview → finish.'
      : '页面已引用 ./styles.css / ./main.js。请先 write_file 写出这两份（不要仍是空白起始样式/脚本），再 check_preview → finish。'
  }
  return locale === 'en'
    ? 'The page links ./styles.css / ./main.js. write_file those files first (not the blank starter), then check_preview.'
    : '页面已引用 ./styles.css / ./main.js。请先 write_file 写出这两份（不要仍是空白起始样式/脚本），再 check_preview。'
}

/** Prefab empty page is not a passed preview / MiniCPM finish. */
export function emptyStarterPreviewGateMessage(
  files: AppFileMap | null | undefined,
  locale: 'zh-CN' | 'en' = 'zh-CN',
  opts?: {
    harnessPackId?: string
    requestedCapabilities?: PocketApp['requestedCapabilities']
  },
): string | null {
  const voxelGate = voxelWorldBuildGateMessage(
    files,
    opts?.harnessPackId,
    opts?.requestedCapabilities,
    locale,
  )
  if (voxelGate) return voxelGate
  if (
    opts?.harnessPackId === OFFICIAL_HARNESS_IDS.voxel ||
    isVoxelWorldApp({
      files: files || undefined,
      requestedCapabilities: opts?.requestedCapabilities,
    })
  ) {
    return null
  }
  if (isEmptyStarterApp(files)) {
    return locale === 'en'
      ? 'This is still the blank starter page. write_file index.html / styles.css / main.js with a usable page first, then check_preview.'
      : '还是空白起始页。请先 write_file 写出 index.html / styles.css / main.js，做成能用的页面后再 check_preview。'
  }
  return siblingAssetIncompleteMessage(files, locale, 'preview')
}

export function emptyStarterFinishGateMessage(
  files: AppFileMap | null | undefined,
  harnessPackId: string | undefined,
  locale: 'zh-CN' | 'en' = 'zh-CN',
  making?: boolean,
): string | null {
  const empty = isEmptyStarterApp(files)
  const minicpm = isMinicpmFamilyPackId(harnessPackId)
  if (empty && (minicpm || making)) {
    if (isMinicpm2bPackId(harnessPackId)) {
      return locale === 'en'
        ? 'This is still the blank starter page. Write a usable page first (write_file or paste complete fenced index.html / styles.css / main.js), then check_preview → finish.'
        : '还是空白起始页。请先写出能用的页面（write_file 或围栏贴齐 index.html / styles.css / main.js）再 check_preview → finish。'
    }
    return locale === 'en'
      ? 'This is still the blank starter page. write_file index.html / styles.css / main.js, then check_preview → finish.'
      : '还是空白起始页。请先 write_file 写出 index.html / styles.css / main.js 再 check_preview → finish。'
  }
  if (!minicpm) return null
  return siblingAssetIncompleteMessage(files, locale, 'finish')
}

/**
 * Voxel pack / declared world still on the empty starter world is not finished.
 * Same contract as check_preview: overlay must build the world, or world.pvox.
 */
export function voxelEmptyIslandFinishGateMessage(
  files: AppFileMap | null | undefined,
  harnessPackId: string | undefined,
  requestedCapabilities?: PocketApp['requestedCapabilities'],
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string | null {
  return voxelWorldBuildGateMessage(
    files,
    harnessPackId,
    requestedCapabilities,
    locale,
  )
}

/** Drop prefab starter overlay files once the workspace is a voxel world. */
export function dropEmptyStarterOverlayFiles(files: AppFileMap): string[] {
  const dropped: string[] = []
  if (files['shared/records.js'] === STARTER_RECORDS_JS || files['shared/records.js'] === RECORDS_V2_JS) {
    delete files['shared/records.js']
    dropped.push('shared/records.js')
  }
  for (const path of ['index.html', 'styles.css', 'main.js'] as const) {
    const body = files[path]
    if (typeof body !== 'string') continue
    if (!isEmptyStarterFile(path, body)) continue
    delete files[path]
    dropped.push(path)
  }
  return dropped
}

/** Copy of files with prefab starter overlay omitted (voxel stage / preview). */
export function filesWithoutPrefabStarterOverlay(
  files: AppFileMap,
): AppFileMap {
  const next: AppFileMap = { ...files }
  dropEmptyStarterOverlayFiles(next)
  return next
}

export function isEmptyStarterApp(
  files: AppFileMap | null | undefined,
): boolean {
  if (!files) return false
  const keys = Object.keys(files)
  if (keys.length === 0) return false
  const html = files['index.html']
  // Plan twins alone (or plan + shared) still need a first app version — treat
  // as empty so make-follow-up after write-first can run.
  if (typeof html !== 'string') {
    return keys.every((key) => isPlanFileKey(key) || key.startsWith('shared/'))
  }
  if (
    html.includes(EMPTY_STARTER_ATTR) &&
    typeof files['page.theme.json'] === 'string' &&
    (typeof files['index.md'] === 'string' || typeof files['page.data.json'] === 'string')
  ) {
    return keys.every(
      (key) =>
        PAGE_STARTER_KEYS.has(key) ||
        key.startsWith('shared/') ||
        isPlanFileKey(key),
    )
  }
  if (!isEmptyStarterHtml(html)) return false
  if (html.includes(EMPTY_STARTER_ATTR)) return true
  const js = files['main.js']
  if (typeof js !== 'string' || !(js.includes(EMPTY_STARTER_JS_NEEDLE) || js.includes(EMPTY_STARTER_JS_NEEDLE_LEGACY))) {
    return false
  }
  return keys.every(isStarterFileKey)
}

/**
 * Meta / list writes often carry the prefab starter still in memory.
 * Do not let that replace a real app that already landed on disk.
 * Empty incoming (no keys) also means "keep disk".
 */
export function shouldPreserveDiskFiles(
  incoming: AppFileMap | null | undefined,
  disk: AppFileMap | null | undefined,
): boolean {
  const incomingKeys = Object.keys(incoming || {})
  if (incomingKeys.length === 0) return true
  if (!disk || Object.keys(disk).length === 0) return false
  return isEmptyStarterApp(incoming) && !isEmptyStarterApp(disk)
}

/** Native preview zeros RunnerFrame files; rain/empty-cover still read the app map. */
export function filesForPreviewRain(opts: {
  nativeIsolatePreview: boolean
  previewMap: AppFileMap
  appFiles: AppFileMap
}): AppFileMap {
  return opts.nativeIsolatePreview ? opts.appFiles : opts.previewMap
}

export function shouldShowCreateCodeRain(opts: {
  skinMode: boolean
  files: AppFileMap | null | undefined
  /**
   * First-create turn still running after the stub page was replaced.
   * Keep the opaque rain so the first write does not drop the waterfall.
   */
  holdCreateCover?: boolean
}): boolean {
  if (opts.skinMode) return false
  if (isEmptyStarterApp(opts.files)) return true
  return Boolean(opts.holdCreateCover)
}

/** Keep the create cover for the whole first-create turn, not just the stub page. */
export function nextCreateCoverHold(opts: {
  busy: boolean
  filesAreStarter: boolean
  coverAlreadyShowing: boolean
}): boolean {
  if (!opts.busy) return false
  return opts.filesAreStarter || opts.coverAlreadyShowing
}
