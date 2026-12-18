/**
 * Resolve paths under the private assembly mirror (mirror of app scripts tree).
 * Requires SEPZOK_ASSEMBLY_ROOT.
 */
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { resolveAssemblyRoot } from '../../packages/plugin-tools/assembly-root.mjs'

export function assemblyPrivatePath(...parts) {
  const root = resolveAssemblyRoot()
  if (!root) throw new Error('Set SEPZOK_ASSEMBLY_ROOT to the assembly checkout.')
  return join(root, 'private', ...parts)
}

export function assemblyPrivateUrl(...parts) {
  return pathToFileURL(assemblyPrivatePath(...parts)).href
}

/** @param {...string} parts */
export function assemblyPrivatePathSoft(...parts) {
  const root = resolveAssemblyRoot()
  if (!root) return null
  return join(root, 'private', ...parts)
}

/** @param {...string} parts */
export function assemblyPrivateImport(...parts) {
  return import(assemblyPrivateUrl(...parts))
}