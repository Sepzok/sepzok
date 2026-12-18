/**
 * Chromium 97 has no :has(). Layout CSS under the shared source roots uses a
 * class or attribute instead. The decoration selectors in ALLOW stay.
 * Any other :has() is a counted hit and can only go down.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { compareCounts, planCountLower, readBaseline } from './ratchet.mjs'
import { trackedSourceFiles } from '../../../scripts/lib/tracked-source.mjs'

export const ALLOW = [
  '.create-look-split:not(:has(.create-look-split-chevron))',
  '.studio-create-im-scope-pick-go:has(+ .studio-create-im-scope-pick-clear)',
  '.studio-create-stage:has(> .studio-create-stage-making)',
]

export function layoutHasBaselinePath(openRoot) {
  return join(openRoot, 'docs/plugin-contract/layout-has-known.json')
}

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '')
}

/**
 * @returns {{ file: string, line: number, selector: string }[]}
 */
export function layoutHasHits(root) {
  /** @type {{ file: string, line: number, selector: string }[]} */
  const hits = []
  for (const file of trackedSourceFiles(root, ['.css'])) {
    const css = stripComments(readFileSync(join(root, file), 'utf8'))
    let from = 0
    while (true) {
      const at = css.indexOf(':has(', from)
      if (at < 0) break
      let back = at
      while (back > 0 && css[back - 1] !== '{' && css[back - 1] !== '}' && css[back - 1] !== ',') {
        back--
      }
      const end = css.indexOf('{', at)
      const selector = css.slice(back, end < 0 ? css.length : end).replace(/\s+/g, ' ').trim()
      const line = css.slice(0, at).split('\n').length
      hits.push({ file, line, selector })
      from = at + 5
    }
  }
  return hits
}

function allowed(selector) {
  return ALLOW.some((sel) => selector.includes(sel))
}

export function layoutHasState(root) {
  const hits = layoutHasHits(root)
  /** @type {Record<string, number>} */
  const current = {}
  /** @type {Map<string, string[]>} */
  const where = new Map()
  let combined = ''
  for (const hit of hits) {
    combined += hit.selector
    if (allowed(hit.selector)) continue
    const key = `${hit.file} ${hit.selector}`
    current[key] = (current[key] || 0) + 1
    const lines = where.get(key) || []
    lines.push(`${hit.file}:${hit.line}`)
    where.set(key, lines)
  }
  /** @type {string[]} */
  const missing = []
  for (const sel of ALLOW) {
    if (!hits.some((hit) => hit.selector.includes(sel))) missing.push(`missing ${sel}`)
  }
  const path = layoutHasBaselinePath(root)
  const baseline = existsSync(path) ? readBaseline(path) : {}
  const compared = compareCounts('layout-has', current, baseline, where)
  return {
    current,
    baseline,
    path,
    errors: [...missing, ...compared.errors],
    hints: compared.hints,
  }
}

export function planLayoutLower(roots) {
  const state = layoutHasState(roots.openRoot)
  const plan = planCountLower(state.current, state.baseline)
  return { ...plan, path: state.path, file: 'layout-has-known.json' }
}
