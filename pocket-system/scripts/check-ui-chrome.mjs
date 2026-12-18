#!/usr/bin/env node
// UI chrome ratchet: native controls, pill radii, opaque white host panels and
// standing hint paragraphs may only go down. Baselines: scripts/guard-baselines.json.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runRatchet } from './lib/ratchet.mjs'
import { trackedSourceFiles } from './lib/tracked-source.mjs'

const ROOT = join(fileURLToPath(import.meta.url), '..', '..')

const METRICS = [
  ['nativeSelect', 'tsx', /<select[\s>]/g],
  ['windowDialogs', 'ts', /\bwindow\.(alert|confirm|prompt)\s*\(/g],
  ['pillRadius', 'css', /border-radius:\s*999px/g],
  ['opaqueWhitePanel', 'css', /background(?:-color)?:\s*#fff(?:fff)?\s*;/gi],
  ['negativeInlineMargin', 'css', /margin-inline:\s*calc\(-1/g],
  ['fieldHintNodes', 'tsx', /className="[^"]*\bfield-hint\b/g],
  ['settingsPageIntro', 'tsx', /settings-page-intro/g],
  // Raw Error.message shown to people; route through userFacingError instead.
  ['rawErrorMessageDisplay', 'tsx', /instanceof Error \? \w+\.message/g],
]

function listed(root, kind) {
  if (kind === 'css') return trackedSourceFiles(root, ['.css'])
  if (kind === 'tsx') {
    return trackedSourceFiles(root, ['.tsx']).filter((f) => !/\.test\./.test(f))
  }
  return trackedSourceFiles(root, ['.ts', '.tsx']).filter((f) => !/\.test\./.test(f))
}

/**
 * Nested src files keep the historical metric. Files that sit directly in a
 * source root, plus every other guard root, are `Added`.
 */
function expanded(file) {
  if (!file.startsWith('src/')) return true
  return !file.slice('src/'.length).includes('/')
}

export function chromeCounts(root = ROOT) {
  const cache = new Map()
  const read = (file) => {
    const text = cache.get(file) ?? readFileSync(join(root, file), 'utf8')
    cache.set(file, text)
    return text
  }
  /** @type {Record<string, number>} */
  const counts = {}
  for (const [name, kind, re] of METRICS) {
    let kernel = 0
    let added = 0
    for (const file of listed(root, kind)) {
      const n = read(file).match(re)?.length ?? 0
      if (expanded(file)) added += n
      else kernel += n
    }
    counts[name] = kernel
    counts[`${name}Added`] = added
  }
  return counts
}

export const counts = chromeCounts()

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exit(runRatchet('check-ui-chrome', counts))
}
