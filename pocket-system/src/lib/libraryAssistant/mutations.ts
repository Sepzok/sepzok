import { appNameKey } from '../appNames.ts'
import type {
  AcceptShare,
  AppIcon,
  CapabilityRequest,
  PocketApp,
  PreferredOrientation,
} from '../../types'
import {
  normalizeAcceptShareArg,
  normalizeRequestedCapabilitiesArg,
} from '../agent/tools/workspace.ts'
import { sanitizeIconColor } from '../appIcons/catalog.ts'
import { ensureIconPaths } from '../appIcons/iconCache.ts'
import { isHomeApp } from '../homes'
import { t } from '../i18n/runtime.ts'
import {
  archiveApps,
  isArchived,
  normalizeCategoryName,
  patchAppMeta,
  restoreApps,
  setAppCategory,
  setAppIcon,
  type AppMetaPatch,
} from '../libraryOrg'
import { excludeTrialApps } from '../officialTemplates/trial.ts'
import { normalizeThemeColor } from '../statusBarTheme.ts'

export type LibraryMetaPatch = AppMetaPatch

export type LibraryMutation =
  | { op: 'set_category'; id: string; category: string }
  | { op: 'set_meta'; id: string; patch: LibraryMetaPatch }
  | {
      op: 'set_icon'
      id: string
      clear?: boolean
      iconId?: string
      color?: string
      background?: string
    }
  | { op: 'archive'; id: string }
  | { op: 'restore'; id: string }

export interface MutationPlan {
  mutations: LibraryMutation[]
  rationale?: string
}

export function mutationKey(m: LibraryMutation): string {
  if (m.op === 'set_category') return `${m.op}:${m.id}:${m.category}`
  if (m.op === 'set_meta') return `${m.op}:${m.id}:${JSON.stringify(m.patch)}`
  if (m.op === 'set_icon') {
    if (m.clear) return `${m.op}:${m.id}:clear`
    return `${m.op}:${m.id}:${m.iconId || ''}:${m.color || ''}:${m.background || ''}`
  }
  return `${m.op}:${m.id}`
}

function parseOrientation(
  raw: unknown,
): PreferredOrientation | null | undefined {
  if (raw === undefined) return undefined
  if (raw === null) return null
  if (raw === 'any' || raw === 'landscape' || raw === 'portrait') return raw
  throw new Error(t('library.assistant.error.invalidOrientation'))
}

function parseColorScheme(
  raw: unknown,
): 'light' | 'dark' | null | undefined {
  if (raw === undefined) return undefined
  if (raw === null) return null
  if (raw === 'light' || raw === 'dark') return raw
  throw new Error(t('library.assistant.error.invalidColorScheme'))
}

function parseThemeColor(raw: unknown): string | null | undefined {
  if (raw === undefined) return undefined
  if (raw === null) return null
  if (typeof raw !== 'string') {
    throw new Error(t('library.assistant.error.invalidThemeColor'))
  }
  const tc = normalizeThemeColor(raw)
  if (!tc) throw new Error(t('library.assistant.error.invalidThemeColor'))
  return tc
}

function parseAcceptShare(raw: unknown): AcceptShare | null | undefined {
  if (raw === undefined) return undefined
  if (raw === null) return null
  if (!raw || typeof raw !== 'object') {
    throw new Error(t('library.assistant.error.invalidAcceptShare'))
  }
  return normalizeAcceptShareArg(raw as { mimeTypes?: unknown })
}

function parseRequestedCapabilities(
  raw: unknown,
): CapabilityRequest[] | null | undefined {
  if (raw === undefined) return undefined
  if (raw === null) return null
  return normalizeRequestedCapabilitiesArg(raw)
}

function parseMetaPatch(row: Record<string, unknown>): LibraryMetaPatch | null {
  const patch: LibraryMetaPatch = {}
  let any = false

  if (row.name !== undefined) {
    if (typeof row.name !== 'string') {
      throw new Error(t('library.assistant.error.invalidMetaName'))
    }
    const name = row.name.trim()
    if (name) {
      patch.name = name
      any = true
    }
  }
  if (row.description !== undefined) {
    if (row.description === null) {
      patch.description = null
      any = true
    } else if (typeof row.description === 'string') {
      patch.description = row.description
      any = true
    } else {
      throw new Error(t('library.assistant.error.invalidMetaDescription'))
    }
  }
  if (row.preferredOrientation !== undefined) {
    patch.preferredOrientation = parseOrientation(row.preferredOrientation)
    any = true
  }
  if (row.themeColor !== undefined) {
    patch.themeColor = parseThemeColor(row.themeColor)
    any = true
  }
  if (row.colorScheme !== undefined) {
    patch.colorScheme = parseColorScheme(row.colorScheme)
    any = true
  }
  if (row.acceptShare !== undefined) {
    patch.acceptShare = parseAcceptShare(row.acceptShare)
    any = true
  }
  if (row.requestedCapabilities !== undefined) {
    patch.requestedCapabilities = parseRequestedCapabilities(
      row.requestedCapabilities,
    )
    any = true
  }

  return any ? patch : null
}

export function parseMutationPlan(raw: unknown): MutationPlan {
  if (!raw || typeof raw !== 'object') {
    throw new Error(t('library.assistant.error.invalidPlan'))
  }
  const obj = raw as Record<string, unknown>
  const list = obj.mutations
  if (!Array.isArray(list)) {
    throw new Error(t('library.assistant.error.missingMutations'))
  }
  const mutations: LibraryMutation[] = []
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const row = item as Record<string, unknown>
    const op = row.op
    const id = typeof row.id === 'string' ? row.id.trim() : ''
    if (!id) continue
    if (op === 'set_category') {
      const category = normalizeCategoryName(
        typeof row.category === 'string' ? row.category : '',
      )
      if (!category) continue
      mutations.push({ op: 'set_category', id, category })
    } else if (op === 'set_meta') {
      const patch = parseMetaPatch(row)
      if (!patch) continue
      mutations.push({ op: 'set_meta', id, patch })
    } else if (op === 'set_icon') {
      const clear = row.clear === true
      if (clear) {
        mutations.push({ op: 'set_icon', id, clear: true })
        continue
      }
      const iconId =
        typeof row.iconId === 'string'
          ? row.iconId.trim()
          : typeof row.icon_id === 'string'
            ? row.icon_id.trim()
            : ''
      if (!iconId) {
        throw new Error(t('library.assistant.error.iconNeedsId'))
      }
      mutations.push({
        op: 'set_icon',
        id,
        iconId,
        ...(typeof row.color === 'string' && row.color.trim()
          ? { color: row.color.trim() }
          : {}),
        ...(typeof row.background === 'string' && row.background.trim()
          ? { background: row.background.trim() }
          : {}),
      })
    } else if (op === 'archive') {
      mutations.push({ op: 'archive', id })
    } else if (op === 'restore') {
      mutations.push({ op: 'restore', id })
    } else if (op === 'purge' || op === 'delete') {
      throw new Error(t('library.assistant.error.purgeForbidden'))
    }
  }
  const rationale =
    typeof obj.rationale === 'string' ? obj.rationale.trim() : undefined
  return { mutations, rationale: rationale || undefined }
}

/**
 * Resolve a mutation ref to one library app.
 * Exact app.id first (any state); else unique name (case-insensitive); else
 * unique packageKey. Names and package keys are matched inside one scope:
 * active apps, or archived apps for `restore` — an archived twin of an active
 * app is not a second candidate. Active names are unique in the store, so a
 * multi-hit means older data; it fails closed, no silent pick.
 */
export function resolveLibraryAppRef(
  ref: string,
  allApps: readonly PocketApp[],
  scope: 'active' | 'archived' = 'active',
): { app: PocketApp } | { error: 'not_found' | 'ambiguous' } {
  const key = ref.trim()
  if (!key) return { error: 'not_found' }
  // Official trial rows share template names with the user's copies and are
  // never offered to the assistant (catalogApps excludes them).
  const apps = excludeTrialApps([...allApps])
  const byId = apps.find((a) => a.id === key)
  if (byId) return { app: byId }

  const inScope = apps.filter((a) =>
    scope === 'archived' ? isArchived(a) : !isArchived(a),
  )
  const nameKey = appNameKey(key)
  const byName = inScope.filter((a) => appNameKey(a.name) === nameKey)
  if (byName.length === 1) return { app: byName[0]! }
  if (byName.length > 1) return { error: 'ambiguous' }

  const byPackage = inScope.filter((a) => {
    const pk = typeof a.packageKey === 'string' ? a.packageKey.trim() : ''
    return pk !== '' && pk === key
  })
  if (byPackage.length === 1) return { app: byPackage[0]! }
  if (byPackage.length > 1) return { error: 'ambiguous' }

  return { error: 'not_found' }
}

export function validateMutationsAgainstApps(
  mutations: LibraryMutation[],
  apps: PocketApp[],
): { ok: LibraryMutation[]; errors: string[] } {
  const ok: LibraryMutation[] = []
  const errors: string[] = []
  for (const m of mutations) {
    const resolved = resolveLibraryAppRef(
      m.id,
      apps,
      m.op === 'restore' ? 'archived' : 'active',
    )
    if ('error' in resolved) {
      errors.push(
        resolved.error === 'ambiguous'
          ? t('library.assistant.error.appAmbiguous', { id: m.id })
          : t('library.assistant.error.appNotFound', { id: m.id }),
      )
      continue
    }
    const app = resolved.app
    const normalized: LibraryMutation =
      m.id === app.id ? m : { ...m, id: app.id }
    if (isHomeApp(app)) {
      errors.push(
        t('library.assistant.error.cannotOrganizeHome', { name: app.name }),
      )
      continue
    }
    if (m.op === 'archive' && isArchived(app)) {
      errors.push(
        t('library.assistant.error.alreadyArchived', { name: app.name }),
      )
      continue
    }
    if (m.op === 'restore' && !isArchived(app)) {
      errors.push(t('library.assistant.error.notArchived', { name: app.name }))
      continue
    }
    if (m.op === 'set_category' && isArchived(app)) {
      errors.push(
        t('library.assistant.error.categorizeInBin', { name: app.name }),
      )
      continue
    }
    ok.push(normalized)
  }
  return { ok, errors }
}

export async function applyMutations(
  mutations: LibraryMutation[],
): Promise<{ applied: number; errors: string[] }> {
  let applied = 0
  const errors: string[] = []
  const byCategory = new Map<string, string[]>()
  const archiveIds: string[] = []
  const restoreIds: string[] = []
  const metaOps: Extract<LibraryMutation, { op: 'set_meta' }>[] = []
  const iconOps: Extract<LibraryMutation, { op: 'set_icon' }>[] = []

  for (const m of mutations) {
    if (m.op === 'set_category') {
      const list = byCategory.get(m.category) || []
      list.push(m.id)
      byCategory.set(m.category, list)
    } else if (m.op === 'archive') {
      archiveIds.push(m.id)
    } else if (m.op === 'restore') {
      restoreIds.push(m.id)
    } else if (m.op === 'set_meta') {
      metaOps.push(m)
    } else if (m.op === 'set_icon') {
      iconOps.push(m)
    }
  }

  try {
    for (const [category, ids] of byCategory) {
      applied += await setAppCategory(ids, category)
    }
    if (archiveIds.length) applied += await archiveApps(archiveIds)
    if (restoreIds.length) applied += await restoreApps(restoreIds)
    for (const m of metaOps) {
      if (await patchAppMeta(m.id, m.patch)) applied += 1
    }
    for (const m of iconOps) {
      if (m.clear) {
        if (await setAppIcon(m.id, undefined)) applied += 1
        continue
      }
      const iconId = m.iconId?.trim()
      if (!iconId) {
        errors.push(t('library.assistant.error.iconNeedsId'))
        continue
      }
      await ensureIconPaths(iconId)
      const icon: AppIcon = { kind: 'catalog', id: iconId }
      if (m.color !== undefined) {
        icon.color = sanitizeIconColor(m.color, 'currentColor')
      }
      if (m.background !== undefined) {
        icon.background = sanitizeIconColor(m.background, '#1d3a2d')
      }
      if (await setAppIcon(m.id, icon)) applied += 1
    }
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err))
  }
  return { applied, errors }
}

export function summarizeMutations(mutations: LibraryMutation[]): string {
  const cats = mutations.filter((m) => m.op === 'set_category').length
  const metas = mutations.filter((m) => m.op === 'set_meta').length
  const icons = mutations.filter((m) => m.op === 'set_icon').length
  const archives = mutations.filter((m) => m.op === 'archive').length
  const restores = mutations.filter((m) => m.op === 'restore').length
  const parts: string[] = []
  if (cats) parts.push(t('library.assistant.summary.category', { count: cats }))
  if (metas) parts.push(t('library.assistant.summary.meta', { count: metas }))
  if (icons) parts.push(t('library.assistant.summary.icon', { count: icons }))
  if (archives) {
    parts.push(t('library.assistant.summary.archive', { count: archives }))
  }
  if (restores) {
    parts.push(t('library.assistant.summary.restore', { count: restores }))
  }
  return parts.length
    ? parts.join(` ${t('library.assistant.summary.join')} `)
    : t('library.assistant.summary.none')
}

export function formatMetaPatchSummary(patch: LibraryMetaPatch): string {
  const bits: string[] = []
  if (patch.name !== undefined) bits.push(`name=${patch.name}`)
  if (patch.description !== undefined) {
    bits.push(
      patch.description === null
        ? 'description=∅'
        : `description=${patch.description.slice(0, 40)}`,
    )
  }
  if (patch.preferredOrientation !== undefined) {
    bits.push(
      `orientation=${patch.preferredOrientation === null ? '∅' : patch.preferredOrientation}`,
    )
  }
  if (patch.themeColor !== undefined) {
    bits.push(
      `themeColor=${patch.themeColor === null ? '∅' : patch.themeColor}`,
    )
  }
  if (patch.colorScheme !== undefined) {
    bits.push(
      `colorScheme=${patch.colorScheme === null ? '∅' : patch.colorScheme}`,
    )
  }
  if (patch.acceptShare !== undefined) {
    bits.push(
      patch.acceptShare === null
        ? 'acceptShare=∅'
        : `acceptShare=${patch.acceptShare.mimeTypes.join(',')}`,
    )
  }
  if (patch.requestedCapabilities !== undefined) {
    bits.push(
      patch.requestedCapabilities === null
        ? 'caps=∅'
        : `caps=${patch.requestedCapabilities.length}`,
    )
  }
  return bits.join(', ') || '—'
}

export function appToAssistantSummary(app: PocketApp) {
  return {
    id: app.id,
    name: app.name,
    description: (app.description || '').slice(0, 200),
    presetId: app.presetId || null,
    category: normalizeCategoryName(app.category) || null,
    archived: isArchived(app),
    lastOpenedAt: app.lastOpenedAt ?? null,
    openCount: app.openCount ?? 0,
    updatedAt: app.updatedAt,
    createdAt: app.createdAt,
    icon: app.icon?.id ?? null,
    preferredOrientation: app.preferredOrientation ?? null,
    themeColor: app.themeColor ?? null,
    colorScheme: app.colorScheme ?? null,
    acceptShare: app.acceptShare
      ? { mimeTypes: app.acceptShare.mimeTypes }
      : null,
    requestedCapabilities: app.requestedCapabilities
      ? app.requestedCapabilities.map((c) => ({
          connectionId: c.connectionId,
          provider: c.provider,
          capabilities: c.capabilities,
          description: c.description,
        }))
      : null,
  }
}
