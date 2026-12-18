import { useCallback, useEffect, useSyncExternalStore } from 'react'
import {
  readPointsGate,
  refreshPointsGate,
  subscribePointsGate,
  type PointsGateSnapshot,
} from './pointsGate.ts'

export type UsePointsGateResult = PointsGateSnapshot & {
  refresh: () => void
}

export function usePointsGate(surface: 'create' | 'chat'): UsePointsGateResult {
  const subscribe = useCallback(
    (onStoreChange: () => void) => subscribePointsGate(onStoreChange),
    [],
  )
  const getSnapshot = useCallback(
    () => readPointsGate(surface),
    [surface],
  )
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

  const refresh = useCallback(() => {
    void refreshPointsGate()
  }, [])

  useEffect(() => {
    void refreshPointsGate()
  }, [surface])

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refreshPointsGate()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  return { ...snapshot, refresh }
}