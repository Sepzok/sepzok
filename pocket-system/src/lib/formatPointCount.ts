/**
 * Account-quota display units（点）: stored/billed value ÷ 1000.
 * 5,000,000 stored → "5,000"；500 stored → "0.5".
 * Product name stays 额度; the counting unit next to the number is 点.
 */
export function formatPointCount(points: number): string {
  if (!Number.isFinite(points)) return '?'
  const shown = Number((points / 1000).toFixed(1))
  return shown.toLocaleString()
}
