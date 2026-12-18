/** Detect sibling CSS/JS links (host inlines these into about:srcdoc). */

const LOCAL_STYLES_RE = /href\s*=\s*["']?(?:\.\.\/|\.\/)?styles\.css\b/i
const LOCAL_MAIN_JS_RE = /src\s*=\s*["']?(?:\.\.\/|\.\/)?main\.js\b/i

export function htmlReferencesSiblingStyles(html: string): boolean {
  return LOCAL_STYLES_RE.test(html)
}

export function htmlReferencesSiblingScript(html: string): boolean {
  return LOCAL_MAIN_JS_RE.test(html)
}

export function htmlReferencesSiblingAssets(html: string): boolean {
  return htmlReferencesSiblingStyles(html) || htmlReferencesSiblingScript(html)
}
