#!/usr/bin/env node
/**
 * Fast `npm run dev` bootstrap.
 *
 * Fill missing generated trees only. Does not regenerate WebGL textures/sfx
 * and does not run the asset-kit quality gate (those stay on packages:build).
 *
 * Force all three steps (still --no-generate, no quality check):
 *   node scripts/predev.mjs --force
 *   POCKET_PREDEV_FORCE=1 npm run dev
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { planPredev } from './lib/predev-plan.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const force =
  process.argv.includes('--force') || process.env.POCKET_PREDEV_FORCE === '1'

const plan = planPredev({
  root: ROOT,
  force,
  existsFn: existsSync,
})
const toRun = plan.filter((step) => step.run)
const skipped = plan.filter((step) => !step.run)

if (skipped.length) {
  console.log(
    `predev: skip ${skipped.map((s) => s.id).join(', ')} (outputs present)`,
  )
}

if (!toRun.length) {
  console.log(
    'predev: nothing to build. Changed a preset / kit / platform example? npm run packages:build',
  )
  process.exit(0)
}

for (const step of toRun) {
  if (step.missing.length) {
    console.log(
      `predev: ${step.label} — missing ${step.missing.join(', ')}`,
    )
  } else {
    console.log(`predev: ${step.label} — forced`)
  }
  const r = spawnSync(
    process.execPath,
    [join(ROOT, 'scripts', step.script), ...step.args],
    { stdio: 'inherit', cwd: ROOT },
  )
  if (r.status !== 0) {
    process.exit(r.status ?? 1)
  }
}
