/**
 * Keep Phone / Desktop host iframes alive across Session Views switches.
 * ViewShell only mounts one Active Component; without this pool each switch
 * destroys the iframe document and cold-boots Vite again.
 */

export type SepzokEmbedKind = 'phone' | 'desktop'

type EmbedEntry = {
  iframe: HTMLIFrameElement
  url: string
  className: string
}

let parkHost: HTMLDivElement | null = null
const embeds = new Map<SepzokEmbedKind, EmbedEntry>()

function ensureParkHost(): HTMLDivElement {
  if (typeof document === 'undefined') {
    throw new Error('sepzokEmbedPool requires document')
  }
  if (parkHost && parkHost.isConnected) return parkHost
  const el = document.createElement('div')
  el.id = 'sepzok-dsh-embed-park'
  el.setAttribute('aria-hidden', 'true')
  el.setAttribute('data-testid', 'sepzok-dsh-embed-park')
  el.style.cssText =
    'position:fixed;left:-9999px;top:0;width:0;height:0;overflow:hidden;opacity:0;pointer-events:none;'
  document.body.appendChild(el)
  parkHost = el
  return el
}

function createIframe(
  kind: SepzokEmbedKind,
  url: string,
  className: string,
): HTMLIFrameElement {
  const iframe = document.createElement('iframe')
  iframe.className = className
  iframe.src = url
  iframe.setAttribute('data-sepzok-embed', kind)
  iframe.setAttribute(
    'data-testid',
    kind === 'phone' ? 'light-app-home-frame' : 'sepzok-desktop-frame',
  )
  return iframe
}

/** Ensure an iframe exists for kind (creates + parks if missing). */
export function ensureSepzokEmbed(
  kind: SepzokEmbedKind,
  url: string,
  className: string,
): HTMLIFrameElement {
  const existing = embeds.get(kind)
  if (existing) {
    if (existing.className !== className) {
      existing.iframe.className = className
      existing.className = className
    }
    if (existing.url !== url) {
      existing.iframe.src = url
      existing.url = url
    }
    return existing.iframe
  }
  const iframe = createIframe(kind, url, className)
  ensureParkHost().appendChild(iframe)
  embeds.set(kind, { iframe, url, className })
  return iframe
}

/** Move (or create) the embed into slot without recreating the document. */
export function adoptSepzokEmbed(
  kind: SepzokEmbedKind,
  slot: HTMLElement,
  url: string,
  className: string,
): HTMLIFrameElement {
  const iframe = ensureSepzokEmbed(kind, url, className)
  if (iframe.parentElement !== slot) {
    slot.appendChild(iframe)
  }
  return iframe
}

/** Park the embed off-screen; keep document alive. */
export function releaseSepzokEmbed(kind: SepzokEmbedKind): void {
  const entry = embeds.get(kind)
  if (!entry) return
  const park = ensureParkHost()
  if (entry.iframe.parentElement !== park) {
    park.appendChild(entry.iframe)
  }
}

/** Warm the inactive view so the first switch skips cold Vite boot. */
export function prefetchSepzokEmbed(
  kind: SepzokEmbedKind,
  url: string,
  className: string,
): HTMLIFrameElement {
  return ensureSepzokEmbed(kind, url, className)
}

export function getSepzokEmbedIframe(
  kind: SepzokEmbedKind,
): HTMLIFrameElement | null {
  return embeds.get(kind)?.iframe ?? null
}

/** Test / dispose helper — tears down park + iframes. */
export function disposeSepzokEmbedPool(): void {
  for (const entry of embeds.values()) {
    entry.iframe.remove()
  }
  embeds.clear()
  if (parkHost) {
    parkHost.remove()
    parkHost = null
  }
}
