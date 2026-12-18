/**
 * After a light app is first generated, decide what “Add to Home Screen”
 * means in this environment: pin the app, install Sepzok, or skip.
 */

import {
  isNativeShell,
  isStandaloneDisplay,
} from '../a2hs'
import { canPinAppShortcut } from '../shortcuts'

export type HomeScreenOfferKind = 'pin-app' | 'install-pocket' | 'none'

export function resolveHomeScreenOffer(env: {
  nativeShell: boolean
  standaloneDisplay: boolean
  canPinAppShortcut: boolean
}): HomeScreenOfferKind {
  if (env.canPinAppShortcut) return 'pin-app'
  if (env.nativeShell || env.standaloneDisplay) return 'none'
  return 'install-pocket'
}

export function detectHomeScreenOffer(): HomeScreenOfferKind {
  return resolveHomeScreenOffer({
    nativeShell: isNativeShell(),
    standaloneDisplay: isStandaloneDisplay(),
    canPinAppShortcut: canPinAppShortcut(),
  })
}
