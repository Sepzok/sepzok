/**
 * Shipping product-icon fills (six triangles).
 * Sole geometry+fill authority: branding/logo.svg (flush).
 * Keep in sync with `promo/logo-morph/geometry.js` → `LOGO_FILLS`.
 */
export const LOGO_FILLS = {
  L: ['#3b82f6', '#1e40af', '#3574e0'] as const,
  R: ['#93c5fd', '#60a5fa', '#5b9af8'] as const,
}

/** Primary accent = logo left mid blue. */
export const LOGO_ACCENT = LOGO_FILLS.L[0]
/** Dim / pressed = logo left deep blue. */
export const LOGO_ACCENT_DIM = LOGO_FILLS.L[1]
/** Soft highlight from logo right wing. */
export const LOGO_ACCENT_SOFT_HEX = LOGO_FILLS.R[0]
/** Light host wash / status bar for the brand skin. */
export const LOGO_HOST_BG_LIGHT = '#f3f6fb'
/** Dark host wash for the brand skin. */
export const LOGO_HOST_BG_DARK = '#0b1220'
