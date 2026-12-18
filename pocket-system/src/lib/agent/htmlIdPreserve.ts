/**
 * Keep HTML ids that JS / light-app tests still reference with string literals.
 * Dropping #ideaStrip while byId('ideaStrip') remains is what broke 音轨速写板 bind().
 * Dynamic byId(id) is ignored.
 *
 * write_file / edit_file only reject when this write removes an id from HTML
 * that is still referenced. Writing JS that names ids the page does not have
 * yet is allowed (page and script land in separate calls). check_preview still
 * fails until those ids are on the page or the references are gone.
 */

const HTML_ID_RE = /\bid\s*=\s*["']([A-Za-z][\w:.-]*)["']/g
const GET_BY_ID_RE = /\b(?:getElementById|byId)\(\s*['"]([A-Za-z][\w:.-]*)['"]/g
const HASH_ID_IN_STRING_RE = /['"`](?:[^'"`]*?)#([A-Za-z][\w:.-]*)/g
const HEX_COLOR_RE = /^[0-9a-fA-F]{3,8}$/

function isHtmlPath(path: string): boolean {
  const lower = path.toLowerCase().replace(/^\.\//, '')
  return lower.endsWith('.html') || lower.endsWith('.htm')
}

function isScriptPath(path: string): boolean {
  const lower = path.toLowerCase().replace(/^\.\//, '')
  return lower.endsWith('.js') || lower.endsWith('.mjs')
}

function isColorToken(id: string): boolean {
  return HEX_COLOR_RE.test(id)
}

export function collectHtmlIds(html: string): Set<string> {
  const ids = new Set<string>()
  const src = String(html || '')
  HTML_ID_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = HTML_ID_RE.exec(src))) {
    ids.add(m[1])
  }
  return ids
}

export function collectLiteralIdRefs(
  source: string,
  opts?: { hashSelectors?: boolean },
): Set<string> {
  const refs = new Set<string>()
  const src = String(source || '')
  GET_BY_ID_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = GET_BY_ID_RE.exec(src))) {
    refs.add(m[1])
  }
  if (opts?.hashSelectors === false) return refs
  HASH_ID_IN_STRING_RE.lastIndex = 0
  while ((m = HASH_ID_IN_STRING_RE.exec(src))) {
    if (!isColorToken(m[1])) refs.add(m[1])
  }
  return refs
}

export function collectWorkspaceHtmlIds(files: Record<string, string>): Set<string> {
  const ids = new Set<string>()
  for (const [path, body] of Object.entries(files)) {
    if (!isHtmlPath(path)) continue
    for (const id of collectHtmlIds(body)) ids.add(id)
  }
  return ids
}

export function collectWorkspaceIdRefs(files: Record<string, string>): Set<string> {
  const refs = new Set<string>()
  for (const [path, body] of Object.entries(files)) {
    if (isHtmlPath(path)) {
      for (const id of collectLiteralIdRefs(body, { hashSelectors: false })) refs.add(id)
    } else if (isScriptPath(path)) {
      for (const id of collectLiteralIdRefs(body)) refs.add(id)
    }
  }
  return refs
}

export function missingHtmlIds(files: Record<string, string>): string[] {
  const hasHtml = Object.keys(files).some((path) => isHtmlPath(path))
  if (!hasHtml) return []
  const ids = collectWorkspaceHtmlIds(files)
  const refs = collectWorkspaceIdRefs(files)
  const missing: string[] = []
  for (const id of refs) {
    if (!ids.has(id)) missing.push(id)
  }
  missing.sort()
  return missing
}

/** Ids this HTML write removed that no remaining page still has, and JS/tests still reference. */
export function htmlIdsDroppedWhileReferenced(
  before: Record<string, string>,
  path: string,
  nextBody: string,
): string[] {
  if (!isHtmlPath(path)) return []
  const previous = before[path] ?? ''
  const oldIds = collectHtmlIds(previous)
  if (oldIds.size === 0) return []
  const proposed = { ...before, [path]: nextBody }
  const stillThere = collectWorkspaceHtmlIds(proposed)
  const refs = collectWorkspaceIdRefs(proposed)
  const dropped: string[] = []
  for (const id of oldIds) {
    if (!stillThere.has(id) && refs.has(id)) dropped.push(id)
  }
  dropped.sort()
  return dropped
}

export function htmlIdMissingNote(missing: string[], locale?: string): string | null {
  if (missing.length === 0) return null
  const list = missing.join(', ')
  if (locale === 'en') {
    return (
      `JS/tests still reference ids that are not in HTML yet: ${list}. ` +
      'Add them to the page, or drop the references. check_preview fails until then.'
    )
  }
  return (
    `JS/测试仍引用这些 id，但页面上还没有：${list}。` +
    '请写进 HTML，或先去掉引用。在这之前 check_preview 不会通过。'
  )
}

export function htmlIdPreserveMessage(missing: string[], locale?: string): string {
  const list = missing.join(', ')
  if (locale === 'en') {
    return (
      `HTML must keep ids still referenced by JS/tests: ${list}. ` +
      'Restore those ids, or update JS/tests first to drop the references, then change HTML.'
    )
  }
  return (
    `HTML 里不能去掉 JS/测试仍在用的 id：${list}。` +
    '请把这些 id 留在页面上，或先改 JS/测试去掉引用再改 HTML。'
  )
}

export function htmlIdPreserveError(
  files: Record<string, string>,
  locale?: string,
): string | null {
  const missing = missingHtmlIds(files)
  if (missing.length === 0) return null
  return htmlIdPreserveMessage(missing, locale)
}

export function assertHtmlIdsPreserved(
  files: Record<string, string>,
  locale?: string,
): void {
  const err = htmlIdPreserveError(files, locale)
  if (err) throw new Error(err)
}
