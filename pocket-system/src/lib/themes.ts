/** Host themes: color + icon identity, with optional light/dark variants. */

import { activateSkin } from './activateSkin.ts'
import {
  loadHostAppearance,
  resolveHostColorScheme,
  type HostColorScheme,
} from './hostAppearance.ts'
import { t } from './i18n/runtime.ts'
import { resolveActiveSkinId } from './capability/appearanceSurface.ts'
import {
  DEFAULT_SKIN_ID,
  isUserSkinId,
  listAllSkinMetas,
  skinDescription,
  skinLabel,
  type SkinId,
  type SkinMeta,
} from './skin.ts'

export type BuiltinThemeId =
  | 'plain'
  | 'hum'
  | 'cobalt'
  | 'editorial'
  | 'bloom'
  | 'terminal'
export type ThemeId = BuiltinThemeId | SkinId

export interface ThemeMeta {
  id: ThemeId
  label: string
  description: string
  /** Swatch used as the theme icon. */
  icon: string
  variants: readonly HostColorScheme[]
  kind: 'builtin' | 'user'
}

const BUILTIN: readonly {
  id: BuiltinThemeId
  icon: string
  variants: readonly HostColorScheme[]
  skinByVariant: Partial<Record<HostColorScheme, SkinId>>
}[] = [
  {
    id: 'plain',
    icon: '#5c3a24',
    variants: ['light', 'dark'],
    skinByVariant: { light: 'plain', dark: 'plain-dark' },
  },
  {
    id: 'hum',
    icon: '#ededed',
    variants: ['light', 'dark'],
    skinByVariant: { light: 'hum', dark: 'hum' },
  },
  {
    id: 'cobalt',
    icon: '#3b82f6',
    variants: ['light', 'dark'],
    skinByVariant: { light: 'cobalt', dark: 'cobalt-dark' },
  },
  {
    id: 'editorial',
    icon: '#2f6b4f',
    variants: ['light'],
    skinByVariant: { light: 'editorial' },
  },
  {
    id: 'bloom',
    icon: '#c45c26',
    variants: ['dark'],
    skinByVariant: { dark: 'bloom' },
  },
  {
    id: 'terminal',
    icon: '#0f8f5c',
    variants: ['light', 'dark'],
    skinByVariant: { light: 'terminal', dark: 'terminal-dark' },
  },
]

const BUILTIN_BY_ID = new Map(BUILTIN.map((row) => [row.id, row]))

export function themeIdFromSkinId(skinId: SkinId): ThemeId {
  if (skinId === 'terminal-dark') return 'terminal'
  if (skinId === 'plain-dark') return 'plain'
  if (skinId === 'cobalt-dark') return 'cobalt'
  return skinId
}

export function loadThemeId(): ThemeId {
  return themeIdFromSkinId(resolveActiveSkinId())
}

function builtinRow(id: ThemeId) {
  return BUILTIN_BY_ID.get(id as BuiltinThemeId)
}

export function themeVariants(id: ThemeId): readonly HostColorScheme[] {
  const row = builtinRow(id)
  if (row) return row.variants
  const meta = listAllSkinMetas().find((m) => m.id === id)
  if (!meta) return ['light']
  return [meta.colorScheme]
}

export function themeHasVariant(id: ThemeId, scheme: HostColorScheme): boolean {
  return themeVariants(id).includes(scheme)
}

export function skinIdForTheme(
  id: ThemeId,
  scheme: HostColorScheme = resolveHostColorScheme(),
): SkinId {
  const row = builtinRow(id)
  if (row) {
    return (
      row.skinByVariant[scheme] ??
      row.skinByVariant[row.variants[0]] ??
      DEFAULT_SKIN_ID
    )
  }
  return id
}

export function missingVariantMessage(
  id: ThemeId,
  scheme: HostColorScheme,
): string | null {
  if (themeHasVariant(id, scheme)) return null
  const label = themeLabel(id)
  return scheme === 'dark'
    ? t('settings.theme.missingDark', { label })
    : t('settings.theme.missingLight', { label })
}

export function themeLabel(id: ThemeId): string {
  if (builtinRow(id)) return skinLabel(id === 'terminal' ? 'terminal' : (id as SkinId))
  return skinLabel(id as SkinId)
}

export function themeDescription(id: ThemeId): string {
  if (id === 'terminal') return skinDescription('terminal')
  if (id === 'plain') return skinDescription('plain')
  return skinDescription(id as SkinId)
}

export function themeIcon(id: ThemeId): string {
  const row = builtinRow(id)
  if (row) return row.icon
  const meta = listAllSkinMetas().find((m) => m.id === id)
  return meta?.themeColor ?? '#ededed'
}

function toMeta(id: ThemeId, kind: 'builtin' | 'user', icon: string): ThemeMeta {
  return {
    id,
    label: themeLabel(id),
    description: themeDescription(id),
    icon,
    variants: themeVariants(id),
    kind,
  }
}

export function listThemeMetas(): ThemeMeta[] {
  const builtins = BUILTIN.map((row) => toMeta(row.id, 'builtin', row.icon))
  const users = listAllSkinMetas()
    .filter((m) => m.kind === 'user' || isUserSkinId(m.id))
    .map((m) => toMeta(m.id, 'user', m.themeColor))
  return [...builtins, ...users]
}

export function listThemeSkinMetas(): SkinMeta[] {
  const wanted = new Set<string>(BUILTIN.map((row) => row.id))
  return listAllSkinMetas().filter(
    (m) =>
      wanted.has(themeIdFromSkinId(m.id)) &&
      m.id !== 'terminal-dark' &&
      m.id !== 'plain-dark' &&
      m.id !== 'cobalt-dark',
  )
}

/** Apply a theme family using the current display mode. */
export async function selectTheme(id: ThemeId): Promise<string | null> {
  const scheme = resolveHostColorScheme(loadHostAppearance())
  const warn = missingVariantMessage(id, scheme)
  const skinId = skinIdForTheme(id, scheme)
  await activateSkin(skinId)
  return warn
}

/** Re-apply the active theme after light/dark/system changes. */
export async function applyActiveThemeForScheme(
  scheme: HostColorScheme = resolveHostColorScheme(),
): Promise<string | null> {
  const id = loadThemeId()
  const warn = missingVariantMessage(id, scheme)
  if (warn) return warn
  const skinId = skinIdForTheme(id, scheme)
  if (skinId !== resolveActiveSkinId()) await activateSkin(skinId)
  return null
}
