/** Line rotation for empty canvases. Seed by UTC day so the first line is stable. */

export function emptyDaySeed(nowMs = Date.now()): number {
  return Math.floor(nowMs / 86_400_000)
}

/** `taps` is 1-based after the first peek. Returns 0 when there are no lines. */
export function pickEmptyLineIndex(
  count: number,
  seed: number,
  taps: number,
): number {
  if (count <= 0) return 0
  const offset = Math.max(0, taps - 1)
  return ((seed % count) + offset) % count
}

export function pickEmptyLine(
  lines: readonly string[],
  seed: number,
  taps: number,
): string {
  if (lines.length === 0) return ''
  return lines[pickEmptyLineIndex(lines.length, seed, taps)] ?? ''
}
