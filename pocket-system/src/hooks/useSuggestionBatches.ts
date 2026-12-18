import { useCallback, useEffect, useRef, useState } from 'react'
import {
  allSeenSuggestions,
  appendSuggestionBatch,
  canStepNextBatch,
  canStepPrevBatch,
  currentSuggestionBatch,
  initSuggestionBatches,
  stepSuggestionBatch,
  type SuggestionBatchState,
} from '../lib/suggestionBatches.ts'
import {
  refreshNextSteps,
  type RefreshNextStepsSurface,
} from '../lib/refreshNextSteps.ts'
import { getLocale } from '../lib/i18n/runtime.ts'

export function useSuggestionBatches(input: {
  sourceKey: string
  initialSteps: readonly string[]
  replyText: string
  surface: RefreshNextStepsSurface
}) {
  const initialSig = input.initialSteps.join('\0')
  const [state, setState] = useState<SuggestionBatchState>(() =>
    initSuggestionBatches(input.initialSteps),
  )
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const stateRef = useRef(state)
  stateRef.current = state

  useEffect(() => {
    abortRef.current?.abort()
    abortRef.current = null
    setRefreshing(false)
    setError(false)
    setState(initSuggestionBatches(input.initialSteps))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input.sourceKey, initialSig])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  const refresh = useCallback(() => {
    if (refreshing) return
    abortRef.current?.abort()
    const ac = new AbortController()
    abortRef.current = ac
    setRefreshing(true)
    setError(false)
    const locale = getLocale() === 'en' ? 'en' : 'zh-CN'
    const previousSuggestions = allSeenSuggestions(stateRef.current)
    void refreshNextSteps({
      surface: input.surface,
      replyText: input.replyText,
      previousSuggestions,
      locale,
      signal: ac.signal,
    })
      .then((nextBatch) => {
        if (ac.signal.aborted) return
        setState((prev) => appendSuggestionBatch(prev, nextBatch))
      })
      .catch(() => {
        if (ac.signal.aborted) return
        setError(true)
      })
      .finally(() => {
        if (abortRef.current === ac) {
          abortRef.current = null
          setRefreshing(false)
        }
      })
  }, [input.replyText, input.surface, refreshing])

  const prevBatch = useCallback(() => {
    setError(false)
    setState((prev) => stepSuggestionBatch(prev, -1))
  }, [])

  const nextBatch = useCallback(() => {
    setError(false)
    setState((prev) => stepSuggestionBatch(prev, 1))
  }, [])

  return {
    steps: currentSuggestionBatch(state),
    batchIndex: state.index,
    batchCount: state.batches.length,
    canPrev: canStepPrevBatch(state),
    canNext: canStepNextBatch(state),
    refreshing,
    error,
    refresh,
    prevBatch,
    nextBatch,
  }
}
