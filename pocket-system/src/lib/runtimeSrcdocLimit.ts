import { isAppTestAssetPath } from './runtime/assembleWorkspace.mjs'
import { t } from './i18n/runtime.ts'

/** Whole-package srcdoc ceiling (UTF-16 chars). Above this the WebView white-screens. */
export const RUNTIME_SRCDOC_MAX_CHARS = 8 * 1024 * 1024

export function srcdocSizeMb(chars: number): string {
  return (chars / (1024 * 1024)).toFixed(1)
}

/** HTML entry plus CSS/JS that `assembleAppHtml` inlines. Other files stay out. */
export function runtimeInlineSourceChars(
  files: Record<string, string>,
  entry = 'index.html',
): number {
  const htmlKey = typeof files[entry] === 'string' ? entry : 'index.html'
  let total = 0
  const html = files[htmlKey]
  if (typeof html === 'string') total += html.length
  for (const [path, body] of Object.entries(files)) {
    if (path === htmlKey || typeof body !== 'string') continue
    if (isAppTestAssetPath(path)) continue
    if (
      path.endsWith('.css') ||
      path.endsWith('.js') ||
      path.endsWith('.mjs')
    ) {
      total += body.length
    }
  }
  return total
}

export function assertRuntimeCharsWithinLimit(
  chars: number,
  max: number = RUNTIME_SRCDOC_MAX_CHARS,
): void {
  if (chars <= max) return
  throw new Error(
    t('studio.runner.srcdocTooLarge', {
      size: srcdocSizeMb(chars),
      limit: srcdocSizeMb(max),
    }),
  )
}

export function assertRuntimeSrcdocWithinLimit(
  srcdoc: string,
  max: number = RUNTIME_SRCDOC_MAX_CHARS,
): void {
  assertRuntimeCharsWithinLimit(srcdoc.length, max)
}
