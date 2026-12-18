/** Empty-create draft shape — no brainstorm / direction catalog imports. */

import type { CreatePrefId } from './createPrefs.ts'

export type CreateDraftSparkFormBias = 'either' | 'utility' | 'game'
export type CreateDraftSparkIdeaStyle = 'contained' | 'balanced' | 'open'

export type CreateDraftSnapshot = {
  categoryId: string | null
  topicId: string | null
  categoryIds?: string[]
  topicIds?: string[]
  capabilityIds?: string[]
  invokeActionKeys?: string[]
  ideaNotes?: string
  sparkPicks?: string[]
  sparkFormBias?: CreateDraftSparkFormBias
  sparkIdeaStyle?: CreateDraftSparkIdeaStyle
  medicalSceneConfirmed?: boolean
  topicTitle?: string
  categoryCustom?: string
  topicCustom?: string
  categoryLabel?: string
  topicLabel?: string
  answers: Partial<Record<CreatePrefId, string>>
  customs: Partial<Record<CreatePrefId, string>>
  heavy?: boolean
}

export function emptyCreateDraft(): CreateDraftSnapshot {
  return {
    categoryId: null,
    topicId: null,
    categoryIds: [],
    topicIds: [],
    capabilityIds: [],
    invokeActionKeys: [],
    ideaNotes: '',
    sparkPicks: [],
    sparkFormBias: 'either',
    sparkIdeaStyle: 'balanced',
    medicalSceneConfirmed: false,
    answers: { form: 'app', surface: 'light' },
    customs: {},
  }
}