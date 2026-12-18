import { requestHostAlert } from '../hostDialog.ts'
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
/**
 * One-time Studio tip after the first successful generation:
 * point users to Workbench / 「改应用」 for later edits.
 */

export const FIRST_SUCCESS_MODIFY_TIP_OFFERED_KEY =
  'sepzok.studio.firstSuccessModifyTip.offered'
export const FIRST_SUCCESS_MODIFY_TIP_DISMISSED_KEY =
  'sepzok.studio.firstSuccessModifyTip.dismissed'

function readFlag(key: string): boolean {
  try {
    return hostStorageGet(key) === '1'
  } catch {
    return false
  }
}

function writeFlag(key: string): boolean {
  try {
    hostStorageSet(key, '1')
    return readFlag(key)
  } catch {
    return false
  }
}

export function isFirstSuccessModifyTipDismissed(): boolean {
  return readFlag(FIRST_SUCCESS_MODIFY_TIP_DISMISSED_KEY)
}

export function isFirstSuccessModifyTipOffered(): boolean {
  return readFlag(FIRST_SUCCESS_MODIFY_TIP_OFFERED_KEY)
}

/** User dismissed — never show again. */
export function dismissFirstSuccessModifyTip(): boolean {
  writeFlag(FIRST_SUCCESS_MODIFY_TIP_OFFERED_KEY)
  return writeFlag(FIRST_SUCCESS_MODIFY_TIP_DISMISSED_KEY)
}

/**
 * Whether this successful first-generation run should newly offer the tip.
 * A usable plan on the blank starter is not an app. Skips create-guide
 * (it already teaches modify), a follow-up turn already queued, and prior offer/dismiss.
 */
export function shouldOfferFirstSuccessModifyTip(opts: {
  runOk: boolean
  wasFirstGeneration: boolean
  createGuideActive: boolean
  /** Real page exists. Plan files on the blank starter stay false. */
  appReady: boolean
  /** Host already queued another agent turn (make follow-up). */
  chainedRun?: boolean
}): boolean {
  if (!opts.runOk || !opts.wasFirstGeneration || opts.createGuideActive) {
    return false
  }
  if (!opts.appReady || opts.chainedRun) return false
  if (isFirstSuccessModifyTipDismissed() || isFirstSuccessModifyTipOffered()) {
    return false
  }
  return true
}

/** Host alert; closing it (button, backdrop or back) counts as dismissed. */
export async function presentFirstSuccessModifyTip(copy: {
  title: string
  body: string
  confirmLabel: string
}): Promise<void> {
  writeFlag(FIRST_SUCCESS_MODIFY_TIP_OFFERED_KEY)
  await requestHostAlert(copy)
  dismissFirstSuccessModifyTip()
}
