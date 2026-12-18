import type { FeatureEdition, FeatureFiles } from './types.ts'

/** Paths that are generated on export and must not affect feature identity. */
const IGNORE_PATH_RE = /^icons\/\d+\.png$/

export function normalizeFeatureFiles(files: FeatureFiles): FeatureFiles {
  const out: FeatureFiles = {}
  for (const [rawPath, body] of Object.entries(files || {})) {
    const path = rawPath.replace(/^\.\//, '').trim()
    if (!path || IGNORE_PATH_RE.test(path)) continue
    out[path] = String(body ?? '')
  }
  return out
}

/**
 * Stable content digest for feature tree (files + optional runtime meta slice).
 * Uses FNV-1a 64-bit hex — deterministic, no crypto dependency.
 */
export function contentDigest(
  files: FeatureFiles,
  meta?: Record<string, unknown>,
): string {
  const norm = normalizeFeatureFiles(files)
  const paths = Object.keys(norm).sort()
  let h = 0xcbf29ce484222325n
  const prime = 0x100000001b3n
  const mix = (s: string) => {
    for (let i = 0; i < s.length; i++) {
      h ^= BigInt(s.charCodeAt(i))
      h = (h * prime) & 0xffffffffffffffffn
    }
    h ^= 0n
    h = (h * prime) & 0xffffffffffffffffn
  }
  for (const p of paths) {
    mix('P')
    mix(p)
    mix('B')
    mix(norm[p]!)
  }
  if (meta && Object.keys(meta).length) {
    const keys = Object.keys(meta).sort()
    mix('M')
    for (const k of keys) {
      mix(k)
      mix(JSON.stringify(meta[k]))
    }
  }
  return h.toString(16).padStart(16, '0')
}

export function editionFromFiles(input: {
  files: FeatureFiles
  packageVersion: string
  parents?: string[]
  at?: number
  meta?: Record<string, unknown>
}): FeatureEdition {
  const files = normalizeFeatureFiles(input.files)
  const digest = contentDigest(files, input.meta)
  return {
    digest,
    parents: [...(input.parents ?? [])],
    files,
    packageVersion: input.packageVersion.trim() || '1.0.0',
    at: input.at ?? Date.now(),
    ...(input.meta ? { meta: input.meta } : {}),
  }
}

/** Bump patch segment of semver (1.0.0 → 1.0.1). Non-semver → 1.0.0. */
export function bumpPackagePatch(version: string | undefined): string {
  const v = (version || '').trim()
  const m = /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(v)
  if (!m) return '1.0.0'
  const major = Number(m[1])
  const minor = Number(m[2])
  const patch = Number(m[3]) + 1
  return `${major}.${minor}.${patch}`
}

export function lineageFromAnnex(
  annex: Record<string, unknown> | undefined,
): { digest?: string; parents?: string[] } {
  if (!annex || typeof annex !== 'object') return {}
  const digest =
    typeof annex.content_digest === 'string'
      ? annex.content_digest.trim()
      : undefined
  const raw = annex.edition_parents
  const parents = Array.isArray(raw)
    ? raw.filter((x): x is string => typeof x === 'string' && x.trim() !== '')
    : undefined
  return {
    ...(digest ? { digest } : {}),
    ...(parents?.length ? { parents } : {}),
  }
}
