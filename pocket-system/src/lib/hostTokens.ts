/**
 * Host chrome CSS custom properties required for every skin pack.
 * Matches the semantic set used by builtin [data-skin] blocks in index.css.
 */

export const HOST_TOKEN_KEYS = [
  '--color-bg',
  '--color-bg-elevated',
  '--color-bg-panel',
  '--color-bg-wash',
  '--color-border',
  '--color-border-strong',
  '--color-text',
  '--color-text-muted',
  '--color-accent',
  '--color-accent-dim',
  '--color-accent-soft',
  '--color-accent-glow',
  '--color-hover',
  '--color-chrome',
  '--color-nav-bg',
  '--color-nav-active',
  '--color-btn-fg',
  '--color-btn-primary-hover',
  '--color-warn',
  '--color-warn-border',
  '--color-danger',
  '--color-danger-border',
  '--color-info',
  '--color-info-border',
  '--color-on-danger',
  '--color-scrim',
  '--color-panel-foot-shadow',
  '--font-display',
  '--font-body',
  '--radius',
  '--shadow',
] as const

export type HostTokenKey = (typeof HOST_TOKEN_KEYS)[number]

export type HostTokens = Record<string, string>

/** Default tokens for user skins — logo brand (cobalt light). See logoPalette.ts. */
export const DEFAULT_HOST_TOKENS: Record<HostTokenKey, string> = {
  '--color-bg': '#f3f6fb',
  '--color-bg-elevated': '#ffffff',
  '--color-bg-panel': '#ffffff',
  '--color-bg-wash': '#e8eef8',
  '--color-border': '#d5deee',
  '--color-border-strong': '#a8b8d4',
  '--color-text': '#0f172a',
  '--color-text-muted': '#5b6b86',
  '--color-accent': '#3b82f6',
  '--color-accent-dim': '#1e40af',
  '--color-accent-soft': '#dbeafe',
  '--color-accent-glow': 'rgba(59, 130, 246, 0.14)',
  '--color-hover': '#eef3fb',
  '--color-chrome': 'rgba(243, 246, 251, 0.92)',
  '--color-nav-bg': 'rgba(243, 246, 251, 0.96)',
  '--color-nav-active': '#3b82f6',
  '--color-btn-fg': '#ffffff',
  '--color-btn-primary-hover': '#1e40af',
  '--color-warn': '#9a6b12',
  '--color-warn-border': '#d4b56a',
  '--color-danger': '#c23b3b',
  '--color-danger-border': '#d48a8a',
  '--color-info': '#1f6f9f',
  '--color-info-border': '#9bb4c4',
  '--color-on-danger': '#ffffff',
  '--color-scrim': 'rgba(15, 23, 42, 0.4)',
  '--color-panel-foot-shadow': '0 -10px 28px rgba(15, 23, 42, 0.08)',
  '--font-display':
    "'Plus Jakarta Sans', 'Avenir Next', 'PingFang SC', system-ui, sans-serif",
  '--font-body':
    "'Plus Jakarta Sans', 'Avenir Next', 'PingFang SC', system-ui, sans-serif",
  '--radius': '8px',
  '--shadow': '0 12px 40px rgba(15, 23, 42, 0.1)',
}

/**
 * Fill missing --color-nav-* from chrome/accent.
 * Only for ingesting old skin packs or one-time stored-skin persist.
 */
export function migrateHostTokensNavKeys(tokens: HostTokens): HostTokens {
  const next = { ...tokens }
  if (!next['--color-nav-bg']?.trim()) {
    next['--color-nav-bg'] = next['--color-chrome'] || DEFAULT_HOST_TOKENS['--color-nav-bg']
  }
  if (!next['--color-nav-active']?.trim()) {
    next['--color-nav-active'] =
      next['--color-accent'] || DEFAULT_HOST_TOKENS['--color-nav-active']
  }
  return next
}

export const USER_SKIN_STYLE_ID = 'pocket-user-skin'

export function cloneDefaultHostTokens(): HostTokens {
  return { ...DEFAULT_HOST_TOKENS }
}

/** Validate required keys present and non-empty. Missing → throw (no silent fill). */
export function validateHostTokens(tokens: unknown): HostTokens {
  if (!tokens || typeof tokens !== 'object' || Array.isArray(tokens)) {
    throw new Error('hostTokens 必须是对象')
  }
  const raw = tokens as Record<string, unknown>
  const missing: string[] = []
  const out: HostTokens = {}
  for (const key of HOST_TOKEN_KEYS) {
    const val = raw[key]
    if (typeof val !== 'string' || !val.trim()) {
      missing.push(key)
      continue
    }
    out[key] = val.trim()
  }
  if (missing.length) {
    throw new Error(`hostTokens 缺少必填项：${missing.join(', ')}`)
  }
  return out
}

export function hostTokensToCssBlock(skinId: string, tokens: HostTokens): string {
  const body = HOST_TOKEN_KEYS.map((k) => `  ${k}: ${tokens[k]};`).join('\n')
  return `[data-skin='${skinId}'] {\n${body}\n}`
}

/** Inject or replace the user-skin <style> tag. Clears when tokens is null. */
export function injectUserSkinStyle(
  skinId: string | null,
  tokens: HostTokens | null,
): void {
  if (typeof document === 'undefined') return
  if (typeof document.getElementById !== 'function') return
  const existing = document.getElementById(USER_SKIN_STYLE_ID)
  if (!skinId || !tokens) {
    existing?.remove?.()
    return
  }
  const css = hostTokensToCssBlock(skinId, tokens)
  if (existing) {
    existing.textContent = css
    return
  }
  if (typeof document.createElement !== 'function' || !document.head) return
  const el = document.createElement('style')
  el.id = USER_SKIN_STYLE_ID
  el.textContent = css
  document.head.appendChild(el)
}

export function formatHostTokenSchemaForAgent(): string {
  const lines = HOST_TOKEN_KEYS.map(
    (k) => `  ${k}: ${JSON.stringify(DEFAULT_HOST_TOKENS[k])}`,
  )
  return `必填 CSS 变量（${HOST_TOKEN_KEYS.length} 项，缺一不可）：\n{\n${lines.join(',\n')}\n}`
}
