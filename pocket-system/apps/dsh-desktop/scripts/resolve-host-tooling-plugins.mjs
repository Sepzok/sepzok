/**
 * Cordis-only host tooling (not Session Views space modules).
 * These packages must not ship module.json — catalog discovery would put them in Apps.
 * Wired into `dsh plugin add` from start.mjs; gated in-product by host path (e.g. pocket-system).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
// scripts → dsh-desktop → apps → pocket-system
const pocketRoot = path.resolve(here, '../../..')
const siblingsRoot = path.resolve(pocketRoot, '..')

/**
 * Sibling checkout dir names that are Sepzok/host development tools,
 * not installable Apps modules.
 * @type {{ dirName: string, packageName: string, reason: string }[]}
 */
export const HOST_TOOLING_SIBLINGS = [
  {
    dirName: 'dsh-pack-bench',
    packageName: 'dsh-pack-bench',
    reason:
      '组装工作台：随造开发空间专属 Cordis 工具，按宿主仓路径挂入口，不是空间 Apps 模块',
  },
]

/**
 * Absolute package roots that exist on this machine.
 * @param {string} [root]
 * @returns {string[]}
 */
export function resolveHostToolingPluginRoots(root = siblingsRoot) {
  /** @type {string[]} */
  const out = []
  for (const row of HOST_TOOLING_SIBLINGS) {
    const dir = path.join(root, row.dirName)
    const pkgPath = path.join(dir, 'package.json')
    if (!fs.existsSync(pkgPath)) continue
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
      if (pkg?.name !== row.packageName) continue
    } catch {
      continue
    }
    out.push(path.resolve(dir))
  }
  return out
}
