/** Live idea-scope recipe: purpose / capability / preference tokens. */

import {
  IDEA_CAPABILITY_COMBOS,
  IDEA_CAPABILITY_GROUPS,
  PROVIDE_ACTIONS_ID,
  ideaCapabilityById,
  ideaCapabilityComboById,
  ideaCapabilityComboLabel,
  ideaCapabilityIdsFromDraft,
  ideaCapabilityLabel,
  type IdeaCapabilityId,
} from './ideaCapabilities.ts'
import {
  ideaAppActionChipId,
  invokeActionKeysFromDraft,
  type IdeaAppAction,
} from './ideaAppActions.ts'
import {
  GAMES_POOL_ID,
  canonicalDomainId,
  getTopicById,
  isCustomStoreId,
  isGameCreateDomain,
  storeCategoryLabel,
  storeTopicLabel,
} from './taxonomy.ts'
import {
  CUSTOM_PREF_VALUE,
  prefsForSituation,
  type CreatePrefDef,
  type CreatePrefId,
  type CreateSituation,
} from '../studio/createPrefs.ts'

export type IdeaScopeTabId = 'theme' | 'capability' | 'prefs' | 'actions'

export type IdeaScopePickKind = 'purpose' | 'capability' | 'pref' | 'action'

export type IdeaScopePickClear =
  | { type: 'purpose-cat'; id: string }
  | { type: 'purpose-topic'; id: string }
  | { type: 'spark'; id: string }
  | { type: 'capability'; id: string }
  | { type: 'pref'; id: CreatePrefId }
  | { type: 'action'; id: string }

export type IdeaScopePick = {
  kind: IdeaScopePickKind
  key: string
  label: string
  parentLabel?: string
  bundle?: boolean
  removable: boolean
  jump: {
    tab: IdeaScopeTabId
    capGroupId?: string | null
    prefDimId?: string | null
  }
  clear: IdeaScopePickClear | null
}

export type IdeaScopePickGroup = {
  kind: IdeaScopePickKind
  chips: IdeaScopePick[]
}

export function ideaScopeCapabilityFolderId(id: string): string {
  if (ideaCapabilityComboById(id)) return 'combo'
  const cap = ideaCapabilityById(id)
  if (!cap) return 'combo'
  return cap.row === 'combo' ? 'combo' : cap.group
}

function ideaScopeCapabilityParentLabel(
  id: string,
  locale: 'zh-CN' | 'en',
): string {
  const folder = ideaScopeCapabilityFolderId(id)
  if (folder === 'combo') return locale === 'en' ? 'Combos' : '组合'
  const group = IDEA_CAPABILITY_GROUPS.find((row) => row.id === folder)
  if (!group) return ''
  return locale === 'en' ? group.titleEn : group.titleZh
}

export function ideaScopeCapabilityPicks(
  ids: readonly string[],
  locale: 'zh-CN' | 'en',
): IdeaScopePick[] {
  const selected = ideaCapabilityIdsFromDraft({ capabilityIds: ids })
  const covered = new Set<IdeaCapabilityId>()
  const chips: IdeaScopePick[] = []
  const combos = [...IDEA_CAPABILITY_COMBOS].sort(
    (a, b) => b.members.length - a.members.length,
  )
  for (const combo of combos) {
    if (!combo.members.every((member) => selected.includes(member))) continue
    if (combo.members.every((member) => covered.has(member))) continue
    chips.push({
      kind: 'capability',
      key: `combo:${combo.id}`,
      label: ideaCapabilityComboLabel(combo.id, locale),
      parentLabel: ideaScopeCapabilityParentLabel(combo.id, locale),
      bundle: true,
      removable: true,
      jump: { tab: 'capability', capGroupId: 'combo' },
      clear: { type: 'capability', id: combo.id },
    })
    for (const member of combo.members) covered.add(member)
  }
  for (const id of selected) {
    if (id === PROVIDE_ACTIONS_ID) continue
    if (covered.has(id)) continue
    const label = ideaCapabilityLabel(id, locale)
    if (!label) continue
    chips.push({
      kind: 'capability',
      key: `cap:${id}`,
      label,
      parentLabel: ideaScopeCapabilityParentLabel(id, locale),
      bundle: ideaCapabilityById(id)?.row === 'combo',
      removable: true,
      jump: {
        tab: 'capability',
        capGroupId: ideaScopeCapabilityFolderId(id),
      },
      clear: { type: 'capability', id },
    })
  }
  return chips
}

export function ideaScopeActionPicks(
  keys: readonly string[],
  catalog: readonly IdeaAppAction[],
): IdeaScopePick[] {
  const selected = new Set(invokeActionKeysFromDraft({ invokeActionKeys: keys }))
  const byKey = new Map(catalog.map((row) => [row.key, row]))
  const chips: IdeaScopePick[] = []
  for (const key of selected) {
    const row = byKey.get(key)
    if (!row) continue
    chips.push({
      kind: 'action',
      key: ideaAppActionChipId(row.key),
      label: row.label,
      parentLabel: row.appName,
      removable: true,
      jump: { tab: 'actions' },
      clear: { type: 'action', id: row.key },
    })
  }
  return chips
}

function purposeTopicPick(
  id: string,
  locale: 'zh-CN' | 'en',
  opts: { allowHeavy?: boolean; allowVoxel?: boolean; topicLabel?: string },
): IdeaScopePick | null {
  if (isCustomStoreId(id)) {
    const label = (opts.topicLabel ?? '').trim() || (locale === 'en' ? 'Other' : '其他')
    return {
      kind: 'purpose',
      key: `topic:${id}`,
      label,
      removable: true,
      jump: { tab: 'theme' },
      clear: { type: 'purpose-topic', id },
    }
  }
  const topic = getTopicById(id, {
    allowHeavy: opts.allowHeavy,
    allowVoxel: opts.allowVoxel,
  })
  if (!topic) return null
  const label = storeTopicLabel(id, locale, undefined, {
    allowHeavy: opts.allowHeavy,
    allowVoxel: opts.allowVoxel,
  })
  if (!label) return null
  const parentId =
    topic.id === topic.category && isGameCreateDomain(topic.category)
      ? GAMES_POOL_ID
      : topic.category
  const parentLabel = storeCategoryLabel(parentId, locale)
  return {
    kind: 'purpose',
    key: `topic:${id}`,
    label,
    parentLabel: parentLabel && parentLabel !== label ? parentLabel : undefined,
    removable: true,
    jump: { tab: 'theme' },
    clear: { type: 'purpose-topic', id },
  }
}

function purposeCategoryPick(
  id: string,
  locale: 'zh-CN' | 'en',
  categoryLabel?: string,
): IdeaScopePick | null {
  const label = storeCategoryLabel(id, locale, categoryLabel)
  if (!label) return null
  return {
    kind: 'purpose',
    key: `cat:${id}`,
    label,
    removable: true,
    jump: { tab: 'theme' },
    clear: { type: 'purpose-cat', id },
  }
}

function purposeCategoryCovered(
  categoryId: string,
  coveredCats: Set<string>,
): boolean {
  const canonical = canonicalDomainId(categoryId)
  if (coveredCats.has(categoryId) || coveredCats.has(canonical)) return true
  if (canonical === GAMES_POOL_ID) {
    for (const id of coveredCats) {
      if (id === GAMES_POOL_ID || id.startsWith('game:')) return true
    }
  }
  return false
}

export function ideaScopePurposePicks(opts: {
  locale: 'zh-CN' | 'en'
  categoryIds: readonly string[]
  topicIds: readonly string[]
  categoryLabel?: string
  topicLabel?: string
  allowHeavy?: boolean
  allowVoxel?: boolean
  sparkPicks?: readonly string[]
}): IdeaScopePick[] {
  const chips: IdeaScopePick[] = []
  const coveredCats = new Set<string>()
  let customTopic = false
  for (const topicId of opts.topicIds.filter(Boolean)) {
    const pick = purposeTopicPick(topicId, opts.locale, {
      allowHeavy: opts.allowHeavy,
      allowVoxel: opts.allowVoxel,
      topicLabel: opts.topicLabel,
    })
    if (!pick) continue
    chips.push(pick)
    if (isCustomStoreId(topicId)) {
      customTopic = true
      continue
    }
    const topic = getTopicById(topicId, {
      allowHeavy: opts.allowHeavy,
      allowVoxel: opts.allowVoxel,
    })
    if (topic) {
      coveredCats.add(topic.category)
      coveredCats.add(canonicalDomainId(topic.category))
    }
  }
  for (const categoryId of opts.categoryIds.filter(Boolean)) {
    if (purposeCategoryCovered(categoryId, coveredCats)) continue
    if (isCustomStoreId(categoryId) && customTopic) continue
    const pick = purposeCategoryPick(
      categoryId,
      opts.locale,
      opts.categoryLabel,
    )
    if (pick) chips.push(pick)
  }
  for (const word of opts.sparkPicks ?? []) {
    const label = word.trim()
    if (!label) continue
    chips.push({
      kind: 'purpose',
      key: `spark:${label}`,
      label,
      removable: true,
      jump: { tab: 'theme' },
      clear: { type: 'spark', id: label },
    })
  }
  return chips
}

function prefChipLabel(
  def: CreatePrefDef,
  value: string,
  customs: Partial<Record<CreatePrefId, string>> | undefined,
  tr: (key: string) => string,
): string {
  if (value === CUSTOM_PREF_VALUE) {
    return (customs?.[def.id] ?? '').trim() || tr('studio.createPrefs.opt.custom')
  }
  const opt = def.options.find((row) => row.id === value)
  return opt ? tr(opt.labelKey) : value
}

export function ideaScopePrefCatalog(opts: {
  situation: CreateSituation
  form?: string
}): CreatePrefDef[] {
  return prefsForSituation(opts.situation, { form: opts.form }).filter((def) => {
    if (def.id !== 'form') return true
    return opts.situation !== 'game' && opts.form !== 'game'
  })
}

export function ideaScopePrefOptions(def: CreatePrefDef | undefined): CreatePrefDef['options'][number][] {
  if (!def) return []
  return def.options.filter((opt) => {
    if (opt.id === CUSTOM_PREF_VALUE) return false
    if (def.id === 'form' && opt.id === 'game') return false
    return true
  })
}

export function ideaScopePrefPicks(opts: {
  situation: CreateSituation
  form?: string
  answers: Partial<Record<CreatePrefId, string>>
  customs?: Partial<Record<CreatePrefId, string>>
  tr: (key: string) => string
}): IdeaScopePick[] {
  return ideaScopePrefCatalog(opts).map((def) => {
    const value = opts.answers[def.id] ?? def.defaultValue
    return {
      kind: 'pref' as const,
      key: `pref:${def.id}:${value}`,
      label: prefChipLabel(def, value, opts.customs, opts.tr),
      removable: value !== def.defaultValue,
      jump: { tab: 'prefs' as const, prefDimId: def.id },
      clear: value !== def.defaultValue ? { type: 'pref' as const, id: def.id } : null,
    }
  })
}

export function ideaScopePickGroups(opts: {
  locale: 'zh-CN' | 'en'
  categoryIds: readonly string[]
  topicIds: readonly string[]
  categoryLabel?: string
  topicLabel?: string
  capabilityIds: readonly string[]
  invokeActionKeys?: readonly string[]
  actionCatalog?: readonly IdeaAppAction[]
  answers: Partial<Record<CreatePrefId, string>>
  customs?: Partial<Record<CreatePrefId, string>>
  situation: CreateSituation
  form?: string
  allowHeavy?: boolean
  allowVoxel?: boolean
  sparkPicks?: readonly string[]
  tr: (key: string) => string
}): IdeaScopePickGroup[] {
  const groups: IdeaScopePickGroup[] = []
  const purpose = ideaScopePurposePicks(opts)
  if (purpose.length) groups.push({ kind: 'purpose', chips: purpose })
  const capability = ideaScopeCapabilityPicks(opts.capabilityIds, opts.locale)
  if (capability.length) groups.push({ kind: 'capability', chips: capability })
  const actions: IdeaScopePick[] = []
  if ((opts.capabilityIds ?? []).includes(PROVIDE_ACTIONS_ID)) {
    actions.push({
      kind: 'action',
      key: `cap:${PROVIDE_ACTIONS_ID}`,
      label: ideaCapabilityLabel(PROVIDE_ACTIONS_ID, opts.locale),
      removable: true,
      jump: { tab: 'actions' },
      clear: { type: 'capability', id: PROVIDE_ACTIONS_ID },
    })
  }
  actions.push(
    ...ideaScopeActionPicks(
      opts.invokeActionKeys ?? [],
      opts.actionCatalog ?? [],
    ),
  )
  if (actions.length) groups.push({ kind: 'action', chips: actions })
  const prefs = ideaScopePrefPicks(opts)
  if (prefs.length) groups.push({ kind: 'pref', chips: prefs })
  return groups
}

const STEER_GROUP_LABEL: Record<
  IdeaScopePickKind,
  { zh: string; en: string }
> = {
  purpose: { zh: '用途', en: 'Purpose' },
  capability: { zh: '能力', en: 'Capabilities' },
  action: { zh: '联动', en: 'Connect' },
  pref: { zh: '偏好', en: 'Preferences' },
}

function steerChipLabel(pick: IdeaScopePick): string {
  if (pick.parentLabel && pick.parentLabel !== pick.label) {
    return `${pick.parentLabel} · ${pick.label}`
  }
  return pick.label
}

/**
 * User-visible iterate prefix for explicit scope confirm (iterate_confirm).
 * Do not attach on every modify composer send — remembered prefs clutter the turn.
 */
export function formatIdeaScopeSteerUserText(
  groups: readonly IdeaScopePickGroup[],
  userText: string,
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string {
  const lines = groups
    .filter((group) => group.chips.length)
    .map((group) => {
      const head =
        locale === 'en' ? STEER_GROUP_LABEL[group.kind].en : STEER_GROUP_LABEL[group.kind].zh
      const values = group.chips
        .map((pick) => steerChipLabel(pick))
        .join(locale === 'en' ? '; ' : '；')
      return locale === 'en' ? `${head}: ${values}` : `${head}：${values}`
    })
  const body = userText.trim()
  if (!lines.length) return body
  return body ? `${lines.join('\n')}\n${body}` : lines.join('\n')
}

/** Extra-notes field, then the composer, as one iterate confirm body. */
export function iterateScopeConfirmBody(notes: string, composer: string): string {
  return [notes.trim(), composer.trim()].filter(Boolean).join('\n')
}
