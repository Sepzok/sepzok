/**
 * Public legal pages. Paths and origin come from the channel config.
 */
import { channelConfig } from '../capability/query.ts'

export type PublicLegalKind =
  | 'privacy-policy'
  | 'user-agreement'
  | 'close-account'
  | 'privacy-rights'
  | 'do-not-sell'

export function publicSiteOrigin(): string {
  return channelConfig().publicSiteOrigin.replace(/\/$/, '')
}

export function publicSiteHomeUrl(): string {
  const origin = publicSiteOrigin()
  return origin ? `${origin}/` : ''
}

export function publicLegalUrl(kind: PublicLegalKind): string {
  const origin = publicSiteOrigin()
  const path = channelConfig().legalPaths[kind] || ''
  if (!origin || !path) return ''
  return `${origin}${path.startsWith('/') ? path : `/${path}`}`
}
