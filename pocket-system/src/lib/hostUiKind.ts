/**
 * Host chrome kind: mobile vs desktop. Forced by surface (Mac shell, DSH
 * desktop embed, Vite desktop entry) — never inferred from viewport width.
 * Dock edge on desktop still uses resolveDockPlacement (wide → left, else bottom).
 */

export type HostUiKind = 'mobile' | 'desktop'

function readTruthyQueryFlag(key: string): boolean {
  try {
    if (typeof window === 'undefined') return false
    const raw = new URLSearchParams(window.location.search).get(key)
    if (raw == null) return false
    const v = raw.trim().toLowerCase()
    return v === '' || v === '1' || v === 'true' || v === 'yes'
  } catch {
    return false
  }
}

/**
 * Resolve the host UI kind for this document.
 * Defaults to mobile (Vite default entry, phone installs, DSH phone view).
 */
export function resolveHostUiKind(): HostUiKind {
  if (typeof window === 'undefined') return 'mobile'
  try {
    const envKind = String(
      (import.meta as ImportMeta & { env?: Record<string, string> }).env
        ?.VITE_SEPZOK_HOST_UI || '',
    )
      .trim()
      .toLowerCase()
    if (envKind === 'desktop') return 'desktop'
  } catch {
    /* ignore */
  }
  if (window.location.hostname === 'appassets.sepzok.desktop') return 'desktop'
  if (readTruthyQueryFlag('pocket-desktop-grid')) return 'desktop'
  if (readTruthyQueryFlag('pocket-dsh-desktop')) return 'desktop'
  return 'mobile'
}

/** Desktop compositor / dock edge layout — alias of kind === desktop. */
export function isHostUiDesktop(): boolean {
  return resolveHostUiKind() === 'desktop'
}

/** Phone installs / Vite mobile entry / DSH phone view. */
export function isHostUiMobile(): boolean {
  return resolveHostUiKind() === 'mobile'
}
