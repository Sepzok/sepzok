/**
 * Product guards share SOURCE_ROOTS. vendor is third-party source: coverage
 * still requires it to be listed, and these guards do not treat it as product code.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, lstatSync, realpathSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { SOURCE_ROOTS } from './source-roots.mjs'

export const GUARD_ROOTS = SOURCE_ROOTS.filter((root) => root !== 'vendor')

/** A git symlink to a directory is another checkout mounted here. List that checkout's files. */
function filesBehindDirectoryLink(rel, full) {
  const target = realpathSync(full)
  let repoRoot
  try {
    repoRoot = realpathSync(
      execFileSync('git', ['-C', target, 'rev-parse', '--show-toplevel'], {
        encoding: 'utf8',
      }).trim(),
    )
  } catch {
    return []
  }
  const prefix = relative(repoRoot, target).split(sep).join('/')
  const listed = execFileSync(
    'git',
    ['-C', repoRoot, 'ls-files', '-z', '--', prefix || '.'],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  )
  const out = []
  for (const item of listed.split('\0')) {
    if (!item || item === prefix) continue
    const under =
      prefix && item.startsWith(`${prefix}/`)
        ? item.slice(prefix.length + 1)
        : prefix
          ? ''
          : item
    if (!under) continue
    out.push(`${rel}/${under}`)
  }
  return out
}

/**
 * Paths addressed from this repo. A tracked directory symlink expands to the
 * files in the mounted checkout; the symlink path itself is not a source file.
 * @param {string} cwd
 * @param {string} rel
 */
export function filesAtTrackedPath(cwd, rel) {
  const full = join(cwd, rel)
  let linked = false
  try {
    linked = lstatSync(full).isSymbolicLink()
  } catch {
    return []
  }
  if (!linked) return existsSync(full) ? [rel] : []
  let st
  try {
    st = statSync(full)
  } catch {
    return []
  }
  if (!st.isDirectory()) return [rel]
  return filesBehindDirectoryLink(rel, full)
}

/** @param {string} cwd @param {string[]} files */
export function expandTrackedPaths(cwd, files) {
  return files.flatMap((file) => filesAtTrackedPath(cwd, file))
}

function isReadableFile(cwd, rel) {
  try {
    return statSync(join(cwd, rel)).isFile()
  } catch {
    return false
  }
}

/**
 * @param {string} cwd
 * @param {string[]} extensions extensions including the dot, or empty for every tracked file
 * @param {string[]} [roots]
 */
export function trackedSourceFiles(cwd, extensions = [], roots = GUARD_ROOTS) {
  const specs = roots.filter((root) => existsSync(join(cwd, root)))
  if (!specs.length) return []
  const files = expandTrackedPaths(
    cwd,
    execFileSync('git', ['ls-files', '-z', '--', ...specs], {
      cwd,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    })
      .split('\0')
      .filter(Boolean),
  ).filter((file) => isReadableFile(cwd, file))
  if (!extensions.length) return files
  return files.filter((file) => extensions.some((ext) => file.endsWith(ext)))
}
