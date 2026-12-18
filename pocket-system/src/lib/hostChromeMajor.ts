/**
 * Chromium major from a UA string. No imports on purpose: shared by
 * hostWebViewCompat and hostBackdropPaint without a dependency cycle.
 */

/**
 * Chromium / Chrome / Edg / CriOS major from UA.
 * Returns null when the string has no recognizable Chromium token
 * (desktop Safari, unknown embeds).
 */
export function parseChromeMajorFromUa(ua: string): number | null {
  const m =
    ua.match(/\b(?:Chrome|Chromium|CriOS|Edg|EdgiOS)\/(\d+)\b/i) ||
    ua.match(/\bChrome\/(\d+)\b/i)
  if (!m?.[1]) return null
  const n = Number.parseInt(m[1], 10)
  return Number.isFinite(n) && n > 0 ? n : null
}
