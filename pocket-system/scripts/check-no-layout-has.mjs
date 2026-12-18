#!/usr/bin/env node
/**
 * Chromium 97 has no :has(). Layout rules use a class or attribute instead.
 * Decoration selectors in ALLOW must stay. Every other :has() is a counted
 * hit in docs/plugin-contract/layout-has-known.json and can only go down.
 */
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { layoutHasState } from '../packages/plugin-tools/guards/layout-has.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const report = layoutHasState(root)
for (const hint of report.hints) console.log(`layout-has: ${hint}`)
if (report.errors.length) {
  console.error('layout :has() is limited to the listed selectors')
  for (const row of report.errors) console.error(row)
  process.exit(1)
}
console.log(`ok (${report.errors.length} new, ${Object.keys(report.current).length} known)`)
