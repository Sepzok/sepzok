/** Narrow IME pad gate: drawn key pads must opt into Settings → Keyboard. */

const KEY_ATTR = /data-ime-key\s*=/gi
const FULL_PAGE_CSS =
  /(?:min-|max-)?height\s*:\s*(?:100vh|100dvh)|min-height\s*:\s*var\(\s*--vvh/i

export function joinWorkspaceSource(files: Record<string, string>): string {
  return Object.values(files).join('\n')
}

/** Letter / emoji pad with enough keys — not claim-only or dictation hold. */
export function looksLikeSelectableImePad(files: Record<string, string>): boolean {
  const src = joinWorkspaceSource(files)
  if (!/sepzok\.ime/.test(src)) return false
  const keys = src.match(KEY_ATTR)
  if (keys && keys.length >= 8) return true
  if (/letterRowHtml\s*\(\s*['"][a-z]{8,}/i.test(src)) return true
  return /qwertyuiop/i.test(src) && /data-ime-key/.test(src)
}

export function hasImeFullPageCss(files: Record<string, string>): boolean {
  return FULL_PAGE_CSS.test(joinWorkspaceSource(files))
}

export function imeKeyboardGateMessage(input: {
  files: Record<string, string>
  acceptKeyboard?: true | null
}): string | null {
  if (!looksLikeSelectableImePad(input.files)) return null
  if (input.acceptKeyboard !== true) {
    return [
      '自制按键键盘须 set_meta({ acceptKeyboard: true })，才会出现在设置 → 键盘。',
      '先 read_agent_workflow id=ime-keyboard-skeleton。手势 claim() 仍可占用，但不能代替声明。',
    ].join('\n')
  }
  if (hasImeFullPageCss(input.files)) {
    return [
      '按键键盘面须贴合系统键盘槽：用 height:100%，禁止 100vh / 100dvh / min-height:var(--vvh)。',
      '先 read_platform_example id=ime-pad-fit 与 ime-pad-chrome。',
    ].join('\n')
  }
  return null
}
