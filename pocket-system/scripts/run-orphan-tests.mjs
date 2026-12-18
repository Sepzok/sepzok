#!/usr/bin/env node
/**
 * Run every *.test.ts / *.test.mjs under src/ and scripts/ that no npm test script
 * lists (new tests used to sit unwired and never ran). Known-red files live in
 * EXCLUDED with the wave that owns the fix; remove the line when it is green.
 */
import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

/** @type {Record<string, string>} */
const EXCLUDED = {
  'src/lib/bridgeChannel.test.ts':
    'stop: shipped templates and stored apps still use sepzap- prefixes',
}

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const listed = new Set()
const globToRe = (g) =>
  new RegExp(
    '^' +
      g
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*\*\//g, '(?:.*/)?')
        .replace(/\*/g, '[^/]*') +
      '$',
  )
const patterns = []
for (const [name, cmd] of Object.entries(pkg.scripts)) {
  if (!/test/.test(name)) continue
  for (const tok of String(cmd).match(/[\w@./*-]+\.test\.(?:ts|tsx|mjs)/g) || []) {
    patterns.push(globToRe(tok))
  }
}

function walk(dir, out) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue
    const abs = join(dir, name)
    const st = statSync(abs)
    if (st.isDirectory()) walk(abs, out)
    else if (/\.test\.(?:ts|tsx|mjs)$/.test(name)) out.push(relative(root, abs))
  }
}
const all = []
for (const d of ['src', 'scripts']) walk(join(root, d), all)
for (const f of all) if (patterns.some((re) => re.test(f))) listed.add(f)
const orphans = all.filter((f) => !listed.has(f) && !(f in EXCLUDED)).sort()

if (process.argv.includes('--list')) {
  console.log(orphans.join('\n'))
  process.exit(0)
}
const r = spawnSync(
  process.execPath,
  [
    '--import',
    './scripts/register-ts-resolve.mjs',
    '--experimental-strip-types',
    '--test',
    ...orphans,
  ],
  { cwd: root, stdio: 'inherit' },
)
process.exit(r.status ?? 1)
