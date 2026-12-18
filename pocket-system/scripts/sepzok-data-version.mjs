#!/usr/bin/env node
import { existsSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { resolvePocketDataDir } from './lib/sepzok-data-dir.mjs'
import { resolveWorkspaceTreeRoot } from './lib/sepzok-data-workspace.mjs'
import {
  commitVersionAtRoot,
  listVersionsAtRoot,
  parseVersionCliArgs,
  restoreVersionAtRoot,
} from './lib/sepzok-data-app-versions.mjs'

/**
 * @param {string} dataRoot
 * @param {string} appId
 */
function resolveVersionTreeRoot(dataRoot, appId) {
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
  const parsed = parseVersionCliArgs(process.argv.slice(2))
  if (parsed.help) {
    process.stdout.write(
      `${JSON.stringify({
        ok: true,
        usage:
          'version-app.mjs list|commit|restore --app <id> [--label …] [--version <id>] [--root <dir>]',
      })}\n`,
    )
    process.exit(0)
  }
  if (!parsed.ok) {
    process.stdout.write(
      `${JSON.stringify({ ok: false, error: parsed.error })}\n`,
    )
    process.exit(1)
  }
  const dataRoot = parsed.root
    ? resolve(parsed.root)
    : resolvePocketDataDir()
  const root = resolveVersionTreeRoot(dataRoot, parsed.appId)
  try {
    let report
    if (parsed.cmd === 'list') {
      report = await listVersionsAtRoot({ root, appId: parsed.appId })
    } else if (parsed.cmd === 'commit') {
      report = await commitVersionAtRoot({
        root,
        appId: parsed.appId,
        label: parsed.label,
      })
    } else {
      report = await restoreVersionAtRoot({
        root,
        appId: parsed.appId,
        versionId: parsed.versionId,
      })
    }
    report.dataRoot = dataRoot
    report.root = root
    process.stdout.write(`${JSON.stringify(report)}\n`)
    process.exit(report.ok ? 0 : 1)
  } catch (err) {
    process.stdout.write(
      `${JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      })}\n`,
    )
    process.exit(1)
  }
}

main()
