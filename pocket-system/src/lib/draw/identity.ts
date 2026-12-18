import type { PocketApp } from '../../types.ts'
import {
  DRAW_MIME_LEFTOVERS,
  DRAW_MIME_NEXT,
  DRAW_PACKAGE_PREFIX_LEFTOVERS,
  DRAW_PACKAGE_PREFIX_NEXT,
} from '../engIdLeftovers.ts'

export const DRAW_PACKAGE_PREFIX = DRAW_PACKAGE_PREFIX_NEXT
export const P2D_IMPORT_EXT = '.p2d.json'
export const P2D_IMPORT_MIME = DRAW_MIME_NEXT

const DRAW_PACKAGE_PREFIXES = [
  DRAW_PACKAGE_PREFIX_NEXT,
  ...DRAW_PACKAGE_PREFIX_LEFTOVERS,
] as const

const DRAW_MIMES = [DRAW_MIME_NEXT, ...DRAW_MIME_LEFTOVERS] as const

export function isDrawDocApp(app: Pick<PocketApp, 'packageKey'> | null | undefined): boolean {
  const key = app?.packageKey
  if (!key) return false
  return DRAW_PACKAGE_PREFIXES.some((p) => key.startsWith(p))
}

export function isP2dImportFile(name: string, mime?: string): boolean {
  const lower = name.toLowerCase()
  return (
    lower.endsWith('.p2d.json') ||
    lower.endsWith('.p2d') ||
    (mime != null && (DRAW_MIMES as readonly string[]).includes(mime))
  )
}

export function drawPackageKey(name: string, contentHash: string): string {
  const slug = (name.trim() || 'sprite')
    .replace(/[^a-zA-Z0-9_\-\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'sprite'
  return `${DRAW_PACKAGE_PREFIX}${slug}:${contentHash}`
}
