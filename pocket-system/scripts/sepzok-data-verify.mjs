#!/usr/bin/env node
import { existsSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { resolvePocketDataDir } from './lib/sepzok-data-dir.mjs'
import { resolveWorkspaceTreeRoot } from './lib/sepzok-data-workspace.mjs'
import {
  parseVerifyCliArgs,
  verifyAppAtRoot,
} from './lib/sepzok-data-verify.mjs'

/**
 * Prefer the applied workspace tree; fall back to legacy data-root apps/
 * only when the id exists there (pre-partition creates).
 * @param {string} dataRoot
 * @param {string} appId
 */
function resolveVerifyTreeRoot(dataRoot, appId) {
  const tree = resolveWorkspaceTreeRoot(dataRoot)
  const inTree = join(tree, 'apps', appId, 'files')
  try {
    if (existsSync(inTree) && statSync(inTree).isDirectory()) return tree
  } catch {
    /* try legacy */
  }
  if (tree !== dataRoot) {
    const legacy = join(dataRoot, 'apps', appId, 'files')
    try {
      if (existsSync(legacy) && statSync(legacy).isDirectory()) return dataRoot
    } catch {
      /* missing */
    }
  }
  return tree
}

async function main() {
  const parsed = parseVerifyCliArgs(process.argv.slice(2))
  if (!parsed.ok) {
    process.stdout.write(
      `${JSON.stringify({ ok: false, error: parsed.error })}\n`,
    )
    process.exit(1)
  }
  const dataRoot = parsed.root
    ? resolve(parsed.root)
    : resolvePocketDataDir()
  const root = resolveVerifyTreeRoot(dataRoot, parsed.appId)
  try {
    const report = await verifyAppAtRoot({
      root,
      appId: parsed.appId,
      only: parsed.only,
      requireTests: parsed.requireTests === true,
    })
    report.dataRoot = dataRoot
    process.stdout.write(`${JSON.stringify(report)}\n`)
    process.exit(report.ok ? 0 : 1)
  } catch (err) {
    process.stdout.write(
      `${JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        dataRoot,
        root,
      })}\n`,
    )
    process.exit(1)
  }
}

main()
