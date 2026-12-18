/** Shared pure helpers extracted from LinkedHomePanel. */
export function normalizePeerOrigin(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/\/+$/, '')
}
