/**
 * Source trees product checks have to see.
 * A tracked source file outside this list is uncovered until a check owns it.
 */
export const SOURCE_ROOTS = [
  'src',
  'apps',
  'scripts',
  'vendor',
  'e2e',
  'gateway',
  'plugins',
  'packages',
  'oss/overlay',
  'vite.config.ts',
]

export const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.kt', '.swift', '.mjs']

export function isSourceFile(rel) {
  return SOURCE_EXTENSIONS.some((ext) => rel.endsWith(ext))
}

export function uncoveredSource(files, roots = SOURCE_ROOTS) {
  return files.filter((file) => {
    if (!isSourceFile(file)) return false
    return !roots.some((root) => file === root || file.startsWith(`${root}/`))
  })
}
