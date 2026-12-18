import type { PocketApp } from '../../types.ts'
import type {
  BrainstormFormBias,
  BrainstormIdeaStyle,
} from '../createGuide/brainstormKeywords.ts'
import { hasCreateConversationProgress } from './createImMessages.ts'

export type CreateSaveStatus = 'unsaved' | 'saving' | 'saved' | 'failed'

export type CreateDraftCompare = {
  categoryId: string | null
  topicId: string | null
  categoryIds?: string[]
  topicIds?: string[]
  capabilityIds?: string[]
  invokeActionKeys?: string[]
  ideaNotes?: string
  sparkPicks?: string[]
  sparkFormBias?: BrainstormFormBias
  sparkIdeaStyle?: BrainstormIdeaStyle
  medicalSceneConfirmed?: boolean
  topicTitle?: string
  categoryCustom?: string
  topicCustom?: string
  categoryLabel?: string
  topicLabel?: string,
  answers: Record<string, string | undefined>
  customs: Record<string, string | undefined>
  heavy?: boolean
}

/** Disk write for a create discussion: user joined, already stamped, or 保存. */
export function shouldWriteCreatePersist(opts: {
  force?: boolean
  createPending?: boolean
  messages: readonly Pick<PocketApp['messages'][number], 'role' | 'kind'>[]
}): boolean {
  if (opts.force) return true
  if (opts.createPending === true) return true
  return hasCreateConversationProgress(opts.messages)
}

export function resolveCreateSaveStatus(opts: {
  onDisk: boolean
  dirty: boolean
  saving: boolean
  failed: boolean
}): CreateSaveStatus {
  if (opts.saving) return 'saving'
  if (opts.failed) return 'failed'
  if (opts.onDisk && !opts.dirty) return 'saved'
  return 'unsaved'
}

export function createSaveStatusI18nKey(
  status: CreateSaveStatus,
):
  | 'studio.createIm.saveStatus.unsaved'
  | 'studio.createIm.saveStatus.saving'
  | 'studio.createIm.saveStatus.saved'
  | 'studio.createIm.saveStatus.failed' {
  if (status === 'saving') return 'studio.createIm.saveStatus.saving'
  if (status === 'saved') return 'studio.createIm.saveStatus.saved'
  if (status === 'failed') return 'studio.createIm.saveStatus.failed'
  return 'studio.createIm.saveStatus.unsaved'
}

export function isCreateSaveStatusActionable(status: CreateSaveStatus): boolean {
  return status === 'unsaved' || status === 'failed'
}

const EN_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

function padClock(value: number): string {
  return String(value).padStart(2, '0')
}

function sameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

/** Clock used in 「14:32已保存」. Same calendar day omits the date. */
export function formatCreateSavedClock(
  savedAt: number,
  now: number,
  locale: 'zh-CN' | 'en',
): string {
  const saved = new Date(savedAt)
  const current = new Date(now)
  const clock = `${padClock(saved.getHours())}:${padClock(saved.getMinutes())}`
  if (sameCalendarDay(saved, current)) return clock
  const sameYear = saved.getFullYear() === current.getFullYear()
  if (locale === 'zh-CN') {
    const date = sameYear
      ? `${saved.getMonth() + 1}月${saved.getDate()}日`
      : `${saved.getFullYear()}年${saved.getMonth() + 1}月${saved.getDate()}日`
    return `${date} ${clock}`
  }
  const month = EN_MONTHS[saved.getMonth()] ?? ''
  return sameYear
    ? `${saved.getDate()} ${month} ${clock}`
    : `${saved.getDate()} ${month} ${saved.getFullYear()} ${clock}`
}

export type CreateSaveCaption =
  | {
      kind: 'status'
      key:
        | 'studio.createIm.saveStatus.unsaved'
        | 'studio.createIm.saveStatus.saving'
        | 'studio.createIm.saveStatus.failed'
    }
  | { kind: 'savedAt'; time: string }

export function resolveCreateSaveCaption(opts: {
  status: CreateSaveStatus
  savedAt: number
  now: number
  locale: 'zh-CN' | 'en'
}): CreateSaveCaption {
  if (opts.status === 'saving') {
    return { kind: 'status', key: 'studio.createIm.saveStatus.saving' }
  }
  if (opts.status === 'failed') {
    return { kind: 'status', key: 'studio.createIm.saveStatus.failed' }
  }
  if (opts.status === 'saved') {
    return {
      kind: 'savedAt',
      time: formatCreateSavedClock(opts.savedAt, opts.now, opts.locale),
    }
  }
  return { kind: 'status', key: 'studio.createIm.saveStatus.unsaved' }
}

function draftKey(draft: CreateDraftCompare | null | undefined): string {
  if (!draft) return ''
  return JSON.stringify({
    categoryId: draft.categoryId ?? null,
    topicId: draft.topicId ?? null,
    categoryIds: draft.categoryIds ?? [],
    topicIds: draft.topicIds ?? [],
    capabilityIds: draft.capabilityIds ?? [],
    invokeActionKeys: draft.invokeActionKeys ?? [],
    ideaNotes: draft.ideaNotes ?? '',
    sparkPicks: draft.sparkPicks ?? [],
    sparkFormBias: draft.sparkFormBias ?? 'either',
    sparkIdeaStyle: draft.sparkIdeaStyle ?? 'balanced',
    medicalSceneConfirmed: draft.medicalSceneConfirmed === true,
    topicTitle: draft.topicTitle ?? '',
    categoryCustom: draft.categoryCustom ?? '',
    topicCustom: draft.topicCustom ?? '',
    categoryLabel: draft.categoryLabel ?? '',
    topicLabel: draft.topicLabel ?? '',
    answers: draft.answers ?? {},
    customs: draft.customs ?? {},
    heavy: draft.heavy === true,
  })
}

export function isCreateDraftDirty(
  live: CreateDraftCompare,
  persisted: CreateDraftCompare | null | undefined,
): boolean {
  if (!persisted) return false
  return draftKey(live) !== draftKey(persisted)
}

export function isCreateSaveNameDirty(
  currentName: string,
  nameDraft: string,
): boolean {
  const next = nameDraft.trim()
  return Boolean(next) && next !== currentName
}

export function snapshotCreateDraft(
  draft: CreateDraftCompare,
): CreateDraftCompare {
  return {
    ...draft,
    answers: { ...draft.answers },
    customs: { ...draft.customs },
  }
}

/** What to putApp. Never restamp createPending after the first Agent send. */
export function resolveCreatePersistDocument<T extends PocketApp>(opts: {
  stamped: T
  draft: NonNullable<PocketApp['createDraft']>
  ephemeral: boolean
  stamp: (app: T, draft: NonNullable<PocketApp['createDraft']>) => T
}): T {
  if (!opts.ephemeral && !opts.stamped.createPending) {
    return opts.stamped
  }
  if (opts.ephemeral) {
    return opts.stamp(opts.stamped, opts.draft)
  }
  return { ...opts.stamped, createDraft: opts.draft }
}
