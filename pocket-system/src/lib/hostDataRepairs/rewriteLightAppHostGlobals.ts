/**
 * Rewrite stored light-app source from older host globals onto window.sepzok.
 * Shared by package import and host data repair. Does not alias at runtime.
 */

export const NON_TEXT_PATH =
  /\.(png|jpe?g|webp|gif|webm|mp3|wav|ogg|m4a|woff2?|ttf|otf|eot|ico|bin|pdf|zip|gz|wasm|pvox|pplay)$/i

/** Older host globals (not pocket as a bare English word). */
const BARE_HOST_GLOBALS = /\b(sepzod|suyzoy|sepzap|zaoget)(?![A-Za-z0-9_-])/g

const WINDOW_HOST_GLOBALS =
  /window\.(sepzod|suyzoy|sepzap|zaoget|pocket)(?!Test)\b/g

export function rewriteLightAppHostGlobalBody(body: string): string {
  return String(body)
    .replace(WINDOW_HOST_GLOBALS, 'window.sepzok')
    .replace(BARE_HOST_GLOBALS, 'sepzok')
    // Task-form short reply: leftover slm bridge → reply (no window.slm alias).
    .replace(/\bwindow\.sepzok\.slm\b/g, 'window.sepzok.reply')
    .replace(/\bsepzok\.slm\b/g, 'sepzok.reply')
    .replace(/(['"`])sepzok-slm\1/g, '$1sepzok-reply$1')
    .replace(/(['"`])(?:pocket|zaoget|sepzap|suyzoy|sepzod)-slm\1/g, '$1sepzok-reply$1')
}

export function rewriteLightAppHostGlobals(
  files: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [path, body] of Object.entries(files)) {
    if (NON_TEXT_PATH.test(path)) {
      out[path] = String(body)
      continue
    }
    out[path] = rewriteLightAppHostGlobalBody(String(body))
  }
  return out
}

export function lightAppFilesNeedHostGlobalRewrite(
  files: Record<string, string> | undefined | null,
): boolean {
  if (!files || typeof files !== 'object') return false
  for (const [path, body] of Object.entries(files)) {
    if (NON_TEXT_PATH.test(path)) continue
    const raw = String(body)
    if (rewriteLightAppHostGlobalBody(raw) !== raw) return true
  }
  return false
}
