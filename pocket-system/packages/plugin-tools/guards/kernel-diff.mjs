/**
 * Adding a plugin is a new directory plus channel manifest edits.
 * Those diffs leave kernel source unchanged.
 */
import { execFileSync } from 'node:child_process'

const KERNEL_ROOTS = [
  'src/',
  'packages/plugin-api/',
  'packages/plugin-api-android/',
  'apps/mobile-shell/android/app/src/',
  'apps/mobile-shell/android/plugin-api/',
]

/**
 * @param {string} rel
 */
export function isKernelPath(rel) {
  const norm = rel.replaceAll('\\', '/')
  if (norm.includes('.generated.')) return false
  if (/\.test\.[cm]?[jt]sx?$/.test(norm)) return false
  return KERNEL_ROOTS.some((root) => norm.startsWith(root))
}

/**
 * @param {string} rel
 */
export function isPluginOrChannelPath(rel) {
  const norm = rel.replaceAll('\\', '/')
  if (/^plugins\/[^/]+(\/|$)/.test(norm)) return true
  if (/^channels\/[^/]+\.json$/.test(norm)) return true
  return false
}

/**
 * When every changed path is a plugin directory or a channel manifest,
 * kernel paths in that diff are a failure. A diff that also touches
 * other paths is a kernel change and is not this guard's input.
 * @param {string[]} files
 * @returns {string[]}
 */
export function kernelDriftErrors(files) {
  /** @type {string[]} */
  const kernel = []
  let pluginOrChannel = false
  let other = false
  for (const file of files) {
    if (!file) continue
    if (isKernelPath(file)) kernel.push(file)
    else if (isPluginOrChannelPath(file)) pluginOrChannel = true
    else other = true
  }
  if (!pluginOrChannel || other || kernel.length === 0) return []
  return kernel.map((file) => `kernel file ${file} changed in a plugin and channel manifest diff`)
}

/**
 * @param {string} cwd
 * @returns {string[]}
 */
export function diffNames(cwd, base = process.env.SEPZOK_KERNEL_DIFF_BASE || '') {
  const run = (args) =>
    execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' })
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
  if (base.trim()) return run(['diff', '--name-only', `${base.trim()}...HEAD`])
  /** @type {string[]} */
  const names = []
  try {
    names.push(...run(['diff', '--name-only', 'HEAD']))
    names.push(...run(['diff', '--name-only', '--cached', 'HEAD']))
  } catch {
    // A new repository has no HEAD yet. Untracked names still count.
  }
  names.push(...run(['ls-files', '--others', '--exclude-standard']))
  return [...new Set(names)]
}

function main() {
  const cwd = process.cwd()
  const errors = kernelDriftErrors(diffNames(cwd))
  if (errors.length) {
    console.error(errors.join('\n'))
    process.exit(1)
  }
  console.log('kernel diff: plugin and channel changes leave kernel source unchanged')
}

if (process.argv[1] && process.argv[1].endsWith('kernel-diff.mjs')) main()
