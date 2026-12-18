import {
  useState,
  useCallback,
} from 'react'
import { detectMedicalSceneIntent } from '../../../lib/createGuide/brainstormKeywords.ts'
import type { CreateDraftSnapshot } from '../../../lib/studio/createBrief.ts'
import {
  rememberTypedCreateBrief,
  ideaLuckyScopeKey,
  shouldResetIdeaLuckyFreshness,
} from '../../../lib/studio/createImTurns.ts'

export function useStudioDraftPatch(studioBag: Record<string, any>) {
  const { appRef, createDraftRef, ideaLuckyResetAtRef, setIdeaLuckyResetAt, typedBriefRef } = studioBag
  const [createDraftTick, setCreateDraftTick] = useState(0)
  const [medicalConfirmPending, setMedicalConfirmPending] = useState<
    | null
    | 'brainstorm'
    | 'remix'
    | { kind: 'start_create'; seed: string; adoptSeed?: boolean }
  >(null)
  const patchCreateDraft = useCallback((partial: Partial<CreateDraftSnapshot>) => {
    const next = { ...createDraftRef.current, ...partial }
    if (
      next.medicalSceneConfirmed === true &&
      !detectMedicalSceneIntent(
        next.ideaNotes,
        next.sparkPicks,
        next.categoryLabel,
        next.topicLabel,
        next.categoryCustom,
        next.topicCustom,
      )
    ) {
      next.medicalSceneConfirmed = false
    }
    createDraftRef.current = next
    const brief = partial.ideaNotes
    if (typeof brief === 'string' && brief.trim()) {
      typedBriefRef.current = brief.trim()
      rememberTypedCreateBrief(appRef.current.id, brief)
    }
    setCreateDraftTick((n) => n + 1)
  }, [])
  const rememberIdeaLuckyScope = useCallback(
    (next: Partial<CreateDraftSnapshot>) => {
      const prevKey = ideaLuckyScopeKey(createDraftRef.current)
      const nextKey = ideaLuckyScopeKey({ ...createDraftRef.current, ...next })
      if (!shouldResetIdeaLuckyFreshness(prevKey, nextKey)) return
      const at = Date.now()
      ideaLuckyResetAtRef.current = at
      setIdeaLuckyResetAt(at)
    },
    [],
  )
  const [dismissBusyNote, setDismissBusyNote] = useState('')
  const [ghostBurstDone, setGhostBurstDone] = useState(false)
  const [ghostHandoff, setGhostHandoff] = useState(false)
  const [holdCreateCover, setHoldCreateCover] = useState(false)
  return {
    createDraftTick,
    setCreateDraftTick,
    medicalConfirmPending,
    setMedicalConfirmPending,
    patchCreateDraft,
    rememberIdeaLuckyScope,
    dismissBusyNote,
    setDismissBusyNote,
    ghostBurstDone,
    setGhostBurstDone,
    ghostHandoff,
    setGhostHandoff,
    holdCreateCover,
    setHoldCreateCover,
  }
}
