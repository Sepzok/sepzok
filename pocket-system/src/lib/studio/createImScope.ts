import { isCustomStoreId } from '../createGuide/taxonomyCore.ts'
import type { ChatMessageKind } from '../../types.ts'

export function isCreateImKind(kind: ChatMessageKind | undefined): boolean {
  return (
    kind === 'category' ||
    kind === 'prefs' ||
    kind === 'idea' ||
    kind === 'brief' ||
    kind === 'choice'
  )
}

export type CreateImCategoryAsk = 'category' | 'topic'

/** Empty create is composer-first. Categories only scope「帮我想一个」. */
export function shouldSeedCreateCategoryAsk(_opts?: {
  showCreateSheet: boolean
  intent?: string | null
  hasMessages: boolean
  alreadySeeded: boolean
  autoSubmit?: boolean
}): boolean {
  return false
}

export function ideaCategoryIdsFromDraft(opts: {
  categoryIds?: readonly string[] | null
  categoryId?: string | null
}): string[] {
  if (opts.categoryIds) return opts.categoryIds.filter(Boolean)
  const one = opts.categoryId?.trim() ?? ''
  return one ? [one] : []
}

export function ideaTopicIdsFromDraft(opts: {
  topicIds?: readonly string[] | null
  topicId?: string | null
}): string[] {
  if (opts.topicIds) return opts.topicIds.filter(Boolean)
  const one = opts.topicId?.trim() ?? ''
  return one ? [one] : []
}

export function toggleSelectedId(
  ids: readonly string[],
  id: string,
): string[] {
  const next = ids.filter(Boolean)
  const at = next.indexOf(id)
  if (at >= 0) {
    next.splice(at, 1)
    return next
  }
  next.push(id)
  return next
}

/** Single-select replaces; multi-select toggles. Same id in single stays selected. */
export function applyScopePick(
  ids: readonly string[],
  id: string,
  multi: boolean,
): string[] {
  if (multi) return toggleSelectedId(ids, id)
  return id ? [id] : []
}

export function collapseScopeSelection(ids: readonly string[]): string[] {
  const next = ids.filter(Boolean)
  if (next.length <= 1) return next
  return [next[next.length - 1]]
}

export function canFireLucky(opts: {
  categoryIds?: readonly string[] | null
  categoryId?: string | null
  topicId?: string | null
  categoryCustom?: string
  topicCustom?: string
  capabilityIds?: readonly string[] | null
  invokeActionKeys?: readonly string[] | null
  sparkPicks?: readonly string[] | null
}): boolean {
  if ((opts.sparkPicks ?? []).some((word) => word.trim())) return true
  if ((opts.capabilityIds ?? []).some((id) => id.trim())) return true
  if ((opts.invokeActionKeys ?? []).some((id) => id.trim())) return true
  return ideaCategoryIdsFromDraft(opts).some((id) => !isCustomStoreId(id))
}

/** Empty create no longer parks on a lucky landing — idea page is the default. */
export function shouldShowCreateLuckyLanding(_opts: {
  showCreateSheet: boolean
  hasProgress: boolean
  ideaScopeOpen: boolean
  autoSubmit?: boolean
  hasIdeaCard?: boolean
  ideaBusy?: boolean
}): boolean {
  return false
}

/**
 * Blank create lands on the conversation page. Show the centered「找灵感」
 * control there until the user has progress or has already opened inspire.
 */
export function shouldShowChatInspireEntry(opts: {
  showCreateSheet: boolean
  hasProgress: boolean
  ideaScopeOpen: boolean
  autoSubmit?: boolean
  iterateScope?: boolean
}): boolean {
  if (!opts.showCreateSheet) return false
  if (opts.hasProgress) return false
  if (opts.ideaScopeOpen) return false
  if (opts.autoSubmit) return false
  if (opts.iterateScope) return false
  return true
}

/** Agent loop may cover idea chips; generating an idea must not unmount the bar. */
export function shouldHideCreateIdeaBar(opts: {
  working: boolean
  ideaBusy?: boolean
  barKind: string
}): boolean {
  return opts.working && !opts.ideaBusy && opts.barKind === 'idea'
}

/** Preview foot is home / ask / prompt — not the idea-phase chips. */
export function shouldShowCreateImActionBar(opts: {
  previewCoversList: boolean
  hideWhileWorking: boolean
  ideaScopeOpen: boolean
  luckyLanding: boolean
  barKind: string
  hasWorkingPreview?: boolean
  iterateScope?: boolean
  /** Agent is writing. The iterate opener stays off until the turn ends. */
  busy?: boolean
}): boolean {
  if (opts.hideWhileWorking) return false
  if (opts.iterateScope) {
    if (!opts.ideaScopeOpen && opts.busy) return false
    return true
  }
  if (opts.previewCoversList) return false
  if (opts.ideaScopeOpen) return true
  if (opts.hasWorkingPreview && opts.barKind === 'idea') return false
  return opts.luckyLanding || opts.barKind !== 'empty'
}

export function shouldMatchCreateImIntentOnSend(opts: {
  iterateScope: boolean
}): boolean {
  return !opts.iterateScope
}

export function resolveLuckyTap(opts: {
  ideaScopeOpen: boolean
  canFire: boolean
  hasIdeaCard?: boolean
}): 'open' | 'fire' | 'idle' {
  if (opts.hasIdeaCard) return 'fire'
  if (!opts.ideaScopeOpen) return 'open'
  return opts.canFire ? 'fire' : 'idle'
}

export function shouldClearIdeaScopeOnDraft(opts: {
  ideaScopeOpen: boolean
  hasIdeaCard: boolean
  draft: string
  prevDraft?: string
}): boolean {
  if (!opts.ideaScopeOpen || opts.hasIdeaCard) return false
  const next = opts.draft.trim()
  const prev = (opts.prevDraft ?? '').trim()
  return Boolean(next) && !prev
}

/** Close the picker only when idea generation just finished, not when reopening scope. */
export function shouldCloseIdeaScopeAfterIdea(opts: {
  hasIdeaCard: boolean
  ideaScopeOpen: boolean
  ideaBusy: boolean
  wasIdeaBusy: boolean
}): boolean {
  return (
    opts.hasIdeaCard &&
    opts.ideaScopeOpen &&
    !opts.ideaBusy &&
    opts.wasIdeaBusy
  )
}

export function shouldCloseIdeaScopeOnIntent(intent: string): boolean {
  return (
    intent === 'use_idea' ||
    intent === 'fork_idea' ||
    intent === 'start_making' ||
    intent === 'brief'
  )
}

export function shouldRecordScopePick(ideaScopeOpen: boolean): boolean {
  return !ideaScopeOpen
}

export function emptyIdeaScopeDraft(): {
  categoryId: null
  topicId: null
  categoryIds: string[]
  topicIds: string[]
  ideaNotes: string
  categoryCustom: string
  topicCustom: string
  categoryLabel: string
  topicLabel: string
} {
  return {
    categoryId: null,
    topicId: null,
    categoryIds: [],
    topicIds: [],
    ideaNotes: '',
    categoryCustom: '',
    topicCustom: '',
    categoryLabel: '',
    topicLabel: '',
  }
}

export function categoryAskDetail(
  ask: CreateImCategoryAsk,
  categoryId?: string,
): string {
  return JSON.stringify({
    ask,
    ...(categoryId ? { categoryId } : {}),
  })
}

export function isCustomPickId(id?: string | null): boolean {
  return !id || id === 'custom'
}

export function categoryPickUserLabel(
  categoryLabel: string,
  topicLabel?: string,
): string {
  const category = categoryLabel.trim()
  const topic = topicLabel?.trim() ?? ''
  if (category && topic && category !== topic) return `${category} · ${topic}`
  return topic || category
}

/** Draft label first; empty falls back to the catalog name for that id. */
export function createImCascadeParentLabel(
  categoryLabel?: string | null,
  fallback = '',
): string {
  return categoryLabel?.trim() || fallback.trim()
}

export function resolveCreateImCategoryCascade(opts: {
  showParent: boolean
  topicCount: number
  parentLabel: string
}): {
  showParent: boolean
  showChild: boolean
  childCategory: string | null
} {
  const parentLabel = opts.parentLabel.trim()
  const showChild = opts.topicCount > 0
  return {
    showParent: opts.showParent,
    showChild,
    childCategory: showChild && parentLabel ? parentLabel : null,
  }
}

export function resolveCategoryPick(input: {
  intent: 'pick_category' | 'pick_topic' | 'other'
  categoryId?: string
  topicId?: string
  currentCategoryId?: string | null
}): { commit: boolean } {
  if (input.intent === 'pick_category') {
    return { commit: isCustomPickId(input.categoryId) }
  }
  return { commit: true }
}

export function parseCategoryAsk(
  detail?: string,
): { ask: CreateImCategoryAsk; categoryId?: string } {
  const raw = detail?.trim()
  if (!raw) return { ask: 'category' }
  try {
    const parsed = JSON.parse(raw) as {
      ask?: unknown
      categoryId?: unknown
    }
    const ask = parsed.ask === 'topic' ? 'topic' : 'category'
    const categoryId =
      typeof parsed.categoryId === 'string' && parsed.categoryId.trim()
        ? parsed.categoryId.trim()
        : undefined
    return { ask, categoryId }
  } catch {
    return { ask: 'category' }
  }
}
