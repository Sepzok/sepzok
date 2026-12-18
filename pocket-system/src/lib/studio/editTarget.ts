/** Prefer the app on screen; otherwise the first recent keepable app. */
export function resolveStudioEditApp<T>(
  running: T | null | undefined,
  recent: readonly T[],
): T | null {
  if (running) return running
  return recent[0] ?? null
}
