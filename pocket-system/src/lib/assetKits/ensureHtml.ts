import type { AppFileMap } from '../../types.ts'

/** Prefer entry after these scripts (first match wins). */
const INSERT_AFTER: Record<string, string[]> = {
  'lib/starterAssets.js': ['lib/three.min.js', 'lib/three.js'],
  'lib/starterAssetsHi.js': ['lib/starterAssets.js'],
  'lib/sfxAssets.js': [
    'lib/prettyPipeline.js',
    'lib/starterAssets.js',
    'lib/three.min.js',
  ],
  'lib/characterKit.js': [
    'lib/sfxAssets.js',
    'lib/prettyPipeline.js',
    'lib/starterAssets.js',
    'lib/three.min.js',
  ],
  'lib/vfxKit.js': ['lib/sfxAssets.js', 'lib/starterAssets.js', 'lib/three.min.js'],
  'lib/bgmKit.js': ['lib/sfxAssets.js', 'lib/starterAssets.js', 'lib/three.min.js'],
  'lib/propsKit.js': ['lib/starterAssets.js', 'lib/three.min.js'],
  'lib/portraitKit.js': ['lib/starterAssets.js', 'lib/three.min.js'],
  'lib/enemyKit.js': ['lib/starterAssets.js', 'lib/three.min.js'],
  'lib/envKit.js': ['lib/propsKit.js', 'lib/starterAssets.js', 'lib/three.min.js'],
  'lib/cc0Pbr.js': ['lib/starterAssets.js', 'lib/three.min.js'],
  'lib/cc0Hdri.js': ['lib/cc0Pbr.js', 'lib/starterAssets.js', 'lib/three.min.js'],
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function normalizeWorkspacePath(workspacePath: string): string {
  return workspacePath.replace(/^\.\//, '').replace(/^\/+/, '')
}

function scriptSrcPatterns(workspacePath: string): string[] {
  const p = normalizeWorkspacePath(workspacePath)
  return [`./${p}`, p, `/${p}`]
}

export function htmlHasModuleScript(
  html: string,
  workspacePath: string,
): boolean {
  for (const src of scriptSrcPatterns(workspacePath)) {
    const re = new RegExp(
      `<script[^>]+src=["']${escapeRe(src)}["'][^>]*>`,
      'i',
    )
    if (re.test(html)) return true
  }
  return false
}

function findEntryHtmlPath(files: AppFileMap): string {
  if (typeof files['index.html'] === 'string' && files['index.html'].length > 0) {
    return 'index.html'
  }
  const keys = Object.keys(files)
    .filter((p) => p.endsWith('.html') && typeof files[p] === 'string')
    .sort()
  if (keys[0]) return keys[0]
  throw new Error(
    'ensure_asset_module: 工作区无 HTML 入口，无法挂载 <script>（需要 index.html）',
  )
}

/**
 * Insert `<script src="./workspacePath">` after dependency scripts and before main.js.
 * Returns whether HTML was modified.
 */
export function ensureModuleScriptInHtml(
  files: AppFileMap,
  workspacePath: string,
): { htmlPath: string; patched: boolean; previous?: string } {
  const path = normalizeWorkspacePath(workspacePath)
  const htmlPath = findEntryHtmlPath(files)
  const html = files[htmlPath]
  if (typeof html !== 'string' || !html.trim()) {
    throw new Error(`ensure_asset_module: ${htmlPath} 为空，无法挂载脚本`)
  }

  if (htmlHasModuleScript(html, path)) {
    return { htmlPath, patched: false }
  }

  const tag = `  <script src="./${path}"></script>\n`
  let next = html
  let inserted = false

  const afterList = INSERT_AFTER[path] || ['lib/three.min.js']
  for (const after of afterList) {
    const re = new RegExp(
      `(<script[^>]+src=["'](?:\\./)?${escapeRe(after)}["'][^>]*>\\s*</script>)`,
      'i',
    )
    if (re.test(next)) {
      next = next.replace(re, `$1\n${tag.trimEnd()}`)
      inserted = true
      break
    }
  }

  if (!inserted) {
    const beforeMain = /(<script[^>]+src=["'](?:\.\/)?main\.js["'][^>]*>)/i
    if (beforeMain.test(next)) {
      next = next.replace(beforeMain, `${tag}$1`)
      inserted = true
    }
  }

  if (!inserted) {
    const bodyClose = /<\/body>/i
    if (bodyClose.test(next)) {
      next = next.replace(bodyClose, `${tag}</body>`)
      inserted = true
    }
  }

  if (!inserted) {
    throw new Error(
      `ensure_asset_module: 无法在 ${htmlPath} 插入 <script src="./${path}">（需要 main.js 或 </body>）`,
    )
  }

  // Refuse to leave module after main.js
  const mainIdx = next.search(
    /<script[^>]+src=["'](?:\.\/)?main\.js["']/i,
  )
  const modIdx = next.search(
    new RegExp(
      `<script[^>]+src=["'](?:\\./)?${escapeRe(path)}["']`,
      'i',
    ),
  )
  if (mainIdx >= 0 && modIdx > mainIdx) {
    throw new Error(
      `ensure_asset_module: ${path} 不能排在 main.js 之后（请检查 HTML 脚本顺序）`,
    )
  }

  files[htmlPath] = next
  return { htmlPath, patched: true, previous: html }
}
