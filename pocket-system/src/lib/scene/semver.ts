/** Minimal semver range check for ^x.y.z and exact x.y.z */

export function parseSemver(
  v: string,
): { major: number; minor: number; patch: number } | null {
  const m = String(v || '')
    .trim()
    .match(/^(\d+)\.(\d+)\.(\d+)$/)
  if (!m) return null
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]) }
}

export function satisfiesVersionRange(
  version: string,
  range: string,
): boolean {
  const ver = parseSemver(version)
  if (!ver) return false
  const r = String(range || '').trim()
  if (!r || r === '*' || r === 'x') return true
  if (r.startsWith('^')) {
    const base = parseSemver(r.slice(1))
    if (!base) return false
    if (ver.major !== base.major) return false
    if (ver.minor > base.minor) return true
    if (ver.minor < base.minor) return false
    return ver.patch >= base.patch
  }
  const exact = parseSemver(r)
  if (!exact) return false
  return (
    ver.major === exact.major &&
    ver.minor === exact.minor &&
    ver.patch === exact.patch
  )
}
