import { useState } from 'react'
import type { PointsOffersPlatform } from './earnSourcesAbsent.ts'
import type { EarnResult } from './earnSourcesAbsent.ts'
import type { PointsAccount } from './pointsAccountAbsent.ts'

export function rewardedEarnSourceId() {
  return ''
}

type Options = {
  sourceId?: string
  appId: string | null
  onGoSettings: (section: string) => void
  tr: (key: string) => string
  resumePeek: () => boolean
  resumeClear: () => void
}

export function useEarnSourceTopUp(_options: Options) {
  const [note, setNote] = useState('')
  const platform: PointsOffersPlatform = 'web'
  return {
    earnOn: false,
    busy: false,
    note,
    setNote,
    lastResult: null as EarnResult | null,
    refreshed: null as { account: PointsAccount | null } | null,
    start: async () => {},
    platform,
  }
}