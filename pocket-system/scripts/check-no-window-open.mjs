#!/usr/bin/env node
/**
 * Product code must not call window.open directly — use openExternalUrl instead.
 * Only openExternalUrl.ts may call it.
 *
 * Bundled legal pages live on the WebView's own origin, so their paths may only
 * be rendered in-app (LegalDocViewer, the settings document page). Handing one
 * to openExternalUrl / window.open sends the system browser an address only the
 * installed app can resolve.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { trackedSourceFiles } from './lib/tracked-source.mjs'

const ROOT = join(fileURLToPath(import.meta.url), '..', '..')
const WINDOW_OPEN_ALLOW = new Set(['src/lib/openExternalUrl.ts'])
const LEGAL_PATH_ALLOW = new Set([
  'src/lib/legal/docs.ts',
  'src/components/LegalDocViewer.tsx',
  'src/components/online-settings/OnlineLegalPages.tsx',
])
const LEGAL_PATH_RE = /\blegalDocPath\(|\.path(?:Zh|En)\b/

function productSources(root) {
  return trackedSourceFiles(root, ['.ts', '.tsx']).filter(
    (f) => f && !/\.(test|d)\.tsx?$/.test(f),
  )
}

export function findWindowOpenViolations(root = ROOT) {
  const violations = []
  for (const rel of productSources(root)) {
    if (WINDOW_OPEN_ALLOW.has(rel)) continue
    const text = readFileSync(join(root, rel), 'utf8')
    for (const [i, line] of text.split('\n').entries()) {
      if (line.includes('window.open(')) {
        violations.push({ file: rel, line: i + 1, text: line.trim() })
      }
    }
  }
  return violations
}

export function findLegalDocPathViolations(root = ROOT) {
  const violations = []
  for (const rel of productSources(root)) {
    if (LEGAL_PATH_ALLOW.has(rel)) continue
    const text = readFileSync(join(root, rel), 'utf8')
    for (const [i, line] of text.split('\n').entries()) {
      if (LEGAL_PATH_RE.test(line)) {
        violations.push({ file: rel, line: i + 1, text: line.trim() })
      }
    }
  }
  return violations
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const open = findWindowOpenViolations()
  const legal = findLegalDocPathViolations()
  if (open.length) {
    console.error('check-no-window-open: window.open( is only allowed in openExternalUrl.ts')
    for (const v of open) {
      console.error(`  ${v.file}:${v.line} — use openExternalUrl instead`)
      console.error(`    ${v.text}`)
    }
  }
  if (legal.length) {
    console.error('check-no-window-open: bundled legal pages open in-app only (LegalDocViewer)')
    for (const v of legal) {
      console.error(`  ${v.file}:${v.line} — render <LegalDocViewer docId=… /> instead`)
      console.error(`    ${v.text}`)
    }
  }
  if (open.length || legal.length) process.exit(1)
  console.log('check-no-window-open: ok')
}
