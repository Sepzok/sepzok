/**
 * Host Sepzok launcher mark — not part of the light-app seed catalog
 * (avoids colliding with set_icon / list_icons ids).
 *
 * Raster mirror: branding/host-icon-source.png
 * (regenerate with `npm run icons:host` from branding/logo.svg).
 *
 * `background` is the in-app logo tile. SVG mirror is branding/logo.svg.
 */
export const HOST_ICON = {
  /** Display-only id; not registered in APP_ICON_IDS */
  id: 'host-pocket',
  /** Cocoa outline, also the light tab accent */
  color: '#5c3a24',
  /** Logo tile. Launcher plates use the logo color, not this cream. */
  background: '#fde4bf',
  /** Repo-relative path for `npm run icons:host` */
  source: 'branding/host-icon-source.png',
} as const

/**
 * Store / lite launcher file. Same community mark as the full app.
 */
export const STORE_HOST_ICON = {
  id: 'host-pocket-lite',
  color: HOST_ICON.color,
  /** Opaque launcher / adaptive plate (product SVG has no fill). */
  background: '#eff6ff',
  source: 'branding/lite-icon-source.png',
} as const

/**
 * Ops launcher / tab mark. Same community mark as the consumer app.
 */
export const OPS_HOST_ICON = {
  id: 'host-console',
  color: HOST_ICON.color,
  /** Opaque launcher / adaptive plate (product SVG has no fill). */
  background: '#eff6ff',
  source: 'branding/ops-icon-source.png',
} as const

/**
 * Product-logo stand-in for docs/tests. Launcher PNGs come from
 * `npm run icons:host` (authority: branding/logo.svg).
 */
export function renderHostIconSvg(size = 32): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="${size}" height="${size}"><rect width="120" height="120" rx="25" fill="#103842"/><path fill="#84eed3" d="M28 28h64v25H53v39H28Z"/><circle cx="80" cy="80" r="13" fill="#ffc874"/></svg>`
}
