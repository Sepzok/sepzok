/**
 * First-success “Add to Home Screen” transcript prompt is retired.
 * Storage helpers remain so leftover pin rows can still be dismissed.
 */

import type { HomeScreenOfferKind } from './homeScreenOffer.ts'
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'

export const FIRST_SUCCESS_PIN_TIP_KEY = 'sepzok.studio.firstSuccessPinTip.v1'

const MAX_APP_ENTRIES = 40

export type PinTipStatus = 'offered' | 'dismissed' | 'accepted'

type PinTipStore = Record<string, PinTipStatus>

function readStore(): PinTipStore {
  try {
    const raw = hostStorageGet(FIRST_SUCCESS_PIN_TIP_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {}
    }
    const out: PinTipStore = {}
    for (const [id, status] of Object.entries(parsed)) {
      if (
        status === 'offered' ||
        status === 'dismissed' ||
        status === 'accepted'
      ) {
        out[id] = status
      }
    }
    return out
  } catch {
    return {}
  }
}

function writeStore(store: PinTipStore): boolean {
  try {
    hostStorageSet(FIRST_SUCCESS_PIN_TIP_KEY, JSON.stringify(store))
    return true
  } catch {
    return false
  }
}

function prune(store: PinTipStore): PinTipStore {
  const ids = Object.keys(store)
  if (ids.length <= MAX_APP_ENTRIES) return store
  const drop = ids.slice(0, ids.length - MAX_APP_ENTRIES)
  const next = { ...store }
  for (const id of drop) delete next[id]
  return next
}

function writeStatus(appId: string, status: PinTipStatus): boolean {
  const id = appId.trim()
  if (!id) return false
  const next = prune({ ...readStore(), [id]: status })
  return writeStore(next)
}

export function pinTipStatusFor(appId: string): PinTipStatus | null {
  const id = appId.trim()
  if (!id) return null
  return readStore()[id] ?? null
}

export function markFirstSuccessPinTipOffered(appId: string): boolean {
  return writeStatus(appId, 'offered')
}

export function dismissFirstSuccessPinTip(appId: string): boolean {
  return writeStatus(appId, 'dismissed')
}

export function acceptFirstSuccessPinTip(appId: string): boolean {
  return writeStatus(appId, 'accepted')
}

export function shouldOfferFirstSuccessPinTip(opts?: {
  appId: string
  runOk: boolean
  wasFirstGeneration: boolean
  createGuideActive: boolean
  offerKind: HomeScreenOfferKind
}): boolean {
  void opts
  return false
}

export function shouldResumeFirstSuccessPinTip(appId?: string): boolean {
  void appId
  return false
}

/** After the user accepts a working-app preview — not after layout. */
export function shouldOfferFeatureDoneHomeActions(opts: {
  appId: string
  offerKind: HomeScreenOfferKind
  canPack: boolean
  alreadyPinned?: boolean
  planChecklistOpen?: boolean
}): boolean {
  const id = opts.appId.trim()
  if (!id) return false
  if (opts.planChecklistOpen) return false
  if (pinTipStatusFor(id)) return false
  const canPin = opts.offerKind !== 'none' && !opts.alreadyPinned
  return canPin || opts.canPack
}

export function featureDoneHomeCopy(opts: {
  name: string
  offerKind: HomeScreenOfferKind
  canPack: boolean
  alreadyPinned?: boolean
  tr: (key: string, params?: { name: string }) => string
}): { body: string; addLabel?: boolean; packLabel?: boolean } {
  const name = opts.name.trim() || opts.tr('studio.ask.appFallback', { name: '' })
  const canPin = opts.offerKind !== 'none' && !opts.alreadyPinned
  if (canPin && opts.canPack) {
    return { body: opts.tr('studio.tip.featureDone.pinAndPack.body', { name }), addLabel: true, packLabel: true }
  }
  if (canPin && opts.offerKind === 'install-pocket') {
    return { body: opts.tr('studio.tip.firstSuccessPin.host.body', { name }), addLabel: true }
  }
  if (canPin) {
    return { body: opts.tr('studio.tip.firstSuccessPin.app.body', { name }), addLabel: true }
  }
  return { body: opts.tr('studio.tip.featureDone.pack.body', { name }), packLabel: true }
}

/** Pin / pack after this run is idle — not while a skeleton is still being filled. */
export function readyAskHomeActionFlags(opts: {
  purpose?: string | null
  hasWorkingPreview: boolean
  layoutAsk?: boolean
  createLayoutOpen?: boolean
  runIdle: boolean
  pendingContinue?: boolean
  planChecklistOpen?: boolean
  appId: string
  offerKind: HomeScreenOfferKind
  canPack: boolean
  alreadyPinned?: boolean
}): { add: boolean; pack: boolean } | null {
  void opts.createLayoutOpen
  if (!opts.runIdle || opts.pendingContinue) return null
  if (opts.layoutAsk) return null
  if (opts.purpose === 'plan' || opts.purpose === 'choice') return null
  if (!opts.hasWorkingPreview) return null
  if (
    !shouldOfferFeatureDoneHomeActions({
      appId: opts.appId,
      offerKind: opts.offerKind,
      canPack: opts.canPack,
      alreadyPinned: opts.alreadyPinned,
      planChecklistOpen: opts.planChecklistOpen,
    })
  ) {
    return null
  }
  const add = opts.offerKind !== 'none' && !opts.alreadyPinned
  const pack = opts.canPack
  if (!add && !pack) return null
  return { add, pack }
}

/** After pin / standalone install, only the working-app feedback ask goes away. */
export function shouldDismissFeedbackAskAfterHomeInstall(
  purpose?: string | null,
): boolean {
  return purpose === 'feedback'
}
