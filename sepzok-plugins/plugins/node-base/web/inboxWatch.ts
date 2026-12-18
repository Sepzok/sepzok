import { isHostUiHot, runWhenHostIdle } from '../../../src/lib/hostUiLane.ts'
import { subscribeHostPlugins } from '../../../src/lib/capability/context.ts'
import { injectHostService } from '../../../src/lib/capability/hostServices.ts'
import { HOST_SPACES } from '../../../src/lib/capability/hostPlugins.ts'
import type { CloudApiFacade, PairInboxDigestItem } from '../../../src/lib/capability/cloudApiContract.ts'
import { CLOUD_SESSION_CHANGED_EVENT } from '../../../src/lib/cloud/prefs.ts'
import { isCloudEnabled } from '../../../src/lib/cloud/index.ts'
import { t } from '../../../src/lib/i18n/runtime.ts'
import { scheduleReminder } from '../../../src/lib/reminders.ts'
import { isSelfhostCloudBackend } from '../../../src/lib/cloud/shopSelfhostOnly.ts'
import {
  PAIR_INBOX_POLL_MS,
  loadPairInboxWatchPrefs,
  subscribePairInboxWatchSignals,
} from './inboxWatchPrefs.ts'

export { PAIR_INBOX_POLL_MS } from './inboxWatchPrefs.ts'
export const PAIR_HOST_COALESCE_MS = 10 * 60_000

const lastRemindAt = new Map<string, number>()

export type InboxWatchTickResult = {
  notified: number
  hasPairFns: boolean
  failed: boolean
}

export function dueInboxItems(items: PairInboxDigestItem[]): PairInboxDigestItem[] {
  return items.filter((row) => row.notifyDue && row.unread > 0 && !row.online)
}

export function shouldCoalesceHostRemind(prevAt: number, now = Date.now()): boolean {
  return prevAt > 0 && now - prevAt < PAIR_HOST_COALESCE_MS
}

export type InboxWatchGate = 'off' | 'wait' | 'run'

export function inboxWatchGate(opts: {
  enabled: boolean
  cloudEnabled: boolean
  apiReady: boolean
  signedIn: boolean
}): InboxWatchGate {
  if (!opts.enabled || !opts.cloudEnabled) return 'off'
  if (!opts.apiReady) return 'wait'
  if (!opts.signedIn) return 'off'
  return 'run'
}

export function shouldArmInboxWatch(opts: {
  enabled: boolean
  cloudEnabled: boolean
  signedIn: boolean
}): boolean {
  return inboxWatchGate({ ...opts, apiReady: true }) === 'run'
}

export function shouldIdleAfterInboxTick(opts: {
  failed: boolean
  hasPairFns: boolean
}): boolean {
  return !opts.failed && !opts.hasPairFns
}

async function remindForItem(row: PairInboxDigestItem): Promise<void> {
  const now = Date.now()
  if (shouldCoalesceHostRemind(lastRemindAt.get(row.fnId) || 0, now)) return
  const n = row.unread
  await scheduleReminder(row.serviceAppId || row.appId, {
    id: `pair-inbox:${row.fnId}`,
    in: 0,
    title: t('chrome.pair.inbox.title'),
    body: t('chrome.pair.inbox.body', { name: row.name || t('chrome.pair.inbox.defaultName'), n: String(n) }),
    tag: `pair-inbox:${row.fnId}`,
    mode: 'persist',
  })
  lastRemindAt.set(row.fnId, now)
}

export function signedInPairInboxBackends(api: CloudApiFacade) {
  return api.listBackends().filter(
    (row) => row.signedIn && isSelfhostCloudBackend(row.id),
  )
}

export async function tickPairInboxWatch(): Promise<InboxWatchTickResult> {
  if (!isCloudEnabled()) return { notified: 0, hasPairFns: false, failed: false }
  const api = injectHostService<CloudApiFacade>(HOST_SPACES.cloudApi)
  if (!api?.inboxDigest || !api.pairOp) return { notified: 0, hasPairFns: false, failed: false }
  const backends = signedInPairInboxBackends(api)
  if (!backends.length) return { notified: 0, hasPairFns: false, failed: false }

  let notified = 0
  let hasPairFns = false
  let failed = false
  for (const backend of backends) {
    try {
      const digest = await api.inboxDigest(backend.id)
      const items = digest.items || []
      if (items.length > 0) hasPairFns = true
      for (const row of dueInboxItems(items)) {
        await remindForItem(row)
        await api.pairOp(row.fnId, backend.id, { op: 'markNotified' })
        notified += 1
      }
    } catch {
      failed = true
    }
  }
  return { notified, hasPairFns, failed }
}

export function startPairInboxWatch(): () => void {
  let cancelled = false
  let timer: ReturnType<typeof window.setInterval> | null = null
  let armed = false

  const clearTimer = () => {
    if (timer != null) window.clearInterval(timer)
    timer = null
    armed = false
  }

  const gate = (): InboxWatchGate => {
    const prefs = loadPairInboxWatchPrefs()
    const api = injectHostService<CloudApiFacade>(HOST_SPACES.cloudApi)
    return inboxWatchGate({
      enabled: prefs.enabled,
      cloudEnabled: isCloudEnabled(),
      apiReady: Boolean(api?.inboxDigest && api.pairOp && api.listBackends),
      signedIn: Boolean(api && signedInPairInboxBackends(api).length),
    })
  }

  const canArm = () => gate() === 'run'

  const armTimer = () => {
    const ms = loadPairInboxWatchPrefs().intervalMs || PAIR_INBOX_POLL_MS
    clearTimer()
    timer = window.setInterval(() => {
      void runTick()
    }, ms)
    armed = true
  }

  const runTick = async () => {
    if (cancelled) return
    if (!canArm()) {
      clearTimer()
      return
    }
    if (isHostUiHot()) {
      runWhenHostIdle(() => {
        void runTick()
      }, 'pair_inbox')
      return
    }
    try {
      const result = await tickPairInboxWatch()
      if (cancelled) return
      if (!canArm()) {
        clearTimer()
        return
      }
      if (shouldIdleAfterInboxTick(result)) {
        clearTimer()
        return
      }
      if (!armed) armTimer()
    } catch {
      if (cancelled) return
      if (!canArm()) {
        clearTimer()
        return
      }
      if (!armed) armTimer()
    }
  }

  const syncWatch = () => {
    if (cancelled) return
    clearTimer()
    const state = gate()
    if (state === 'off') return
    if (state === 'wait') return
    void runTick()
  }

  const onVis = () => {
    if (document.visibilityState !== 'visible') return
    if (!armed) return
    void runTick()
  }

  const onSession = () => syncWatch()
  const stopSignals = subscribePairInboxWatchSignals(syncWatch)
  const stopPlugins = subscribeHostPlugins(syncWatch)
  window.addEventListener(CLOUD_SESSION_CHANGED_EVENT, onSession)
  document.addEventListener('visibilitychange', onVis)
  syncWatch()

  return () => {
    cancelled = true
    clearTimer()
    stopSignals()
    stopPlugins()
    window.removeEventListener(CLOUD_SESSION_CHANGED_EVENT, onSession)
    document.removeEventListener('visibilitychange', onVis)
  }
}
