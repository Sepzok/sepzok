import { useState, useCallback, useEffect } from 'react'
import { cloudGetMe } from '../../../../../src/lib/cloud/auth.ts'
import { getCloudSessionToken } from '../../../../../src/lib/cloud/prefs.ts'
import { isAndroidShell, isIosShell } from '../../../../../src/lib/a2hs.ts'
import type { PointsOffersPlatform } from '../../../../../src/lib/points/pointsOffers.ts'
import { listEarnSources, type EarnResult } from './earnSources.ts'
import { consumeResume } from './earnTopUpHelpers.ts'
import { readPointsAccount, type PointsAccount } from './pointsAccount.ts'

export function rewardedEarnSourceId() {
  return listEarnSources().find((row) => typeof row.loadRewardedAdStatus === 'function')?.id ?? ''
}

type Options = {
  sourceId?: string
  appId: string | null
  onGoSettings: (section: string) => void
  tr: (key: string) => string
  resumePeek: () => boolean
  resumeClear: () => void
}

function platformOfShell(): PointsOffersPlatform {
  if (isAndroidShell()) return 'android'
  if (isIosShell()) return 'ios'
  return 'web'
}

function findSource(sourceId: string) {
  return listEarnSources().find((row) => row.id === sourceId) ?? null
}

export function useEarnSourceTopUp({
  sourceId = rewardedEarnSourceId(),
  appId,
  onGoSettings,
  tr,
  resumePeek,
  resumeClear,
}: Options) {
  const source = findSource(sourceId)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [lastResult, setLastResult] = useState<EarnResult | null>(null)
  const [refreshed, setRefreshed] = useState<{ account: PointsAccount | null } | null>(null)
  const platform = platformOfShell()
  const earnOn = Boolean(
    source?.available({
      appId,
      loggedIn: Boolean(getCloudSessionToken()),
      goLogin: () => onGoSettings('online-account'),
      platform,
    }),
  )

  const start = useCallback(async () => {
    const row = findSource(sourceId)
    if (!row || busy) return
    const ctx = {
      appId,
      loggedIn: Boolean(getCloudSessionToken()),
      goLogin: () => onGoSettings('online-account'),
      platform,
    }
    if (!row.available(ctx)) return
    setBusy(true)
    setLastResult(null)
    setRefreshed(null)
    setNote(tr('studio.createQuota.watching'))
    try {
      const result = await row.run(ctx)
      setLastResult(result)
      if (result === 'login') {
        setNote('')
        return
      }
      if (result === 'credited') {
        let account: PointsAccount | null = null
        try {
          const me = await cloudGetMe()
          account = me ? readPointsAccount(me) : null
        } catch {
          account = null
        }
        setRefreshed({ account })
      }
      setNote(
        tr(
          result === 'credited'
            ? 'studio.createQuota.credited'
            : result === 'closed'
              ? 'studio.createQuota.closed'
              : result === 'failed'
                ? 'studio.createQuota.failed'
                : '',
        ),
      )
    } finally {
      setBusy(false)
    }
  }, [appId, busy, onGoSettings, platform, sourceId, tr])

  useEffect(() => {
    const store = { peek: resumePeek, clear: resumeClear }
    if (consumeResume(store, Boolean(getCloudSessionToken()))) void start()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return {
    earnOn,
    busy,
    note,
    setNote,
    lastResult,
    refreshed,
    start,
    platform,
  }
}