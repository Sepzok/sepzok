/** Tell the installed host the dock first frame is up. Desktop no-ops. */

export function isHostColdStartCoverSurface(view: string | null | undefined): boolean {
  return view === 'home' || view === 'scene'
}

export function notifyNativeHostFirstPaint(): void {
  try {
    const g = globalThis as unknown as {
      SepzokAndroid?: { notifyHostFirstPaint?: (token: string) => void }
      SepzokIos?: { notifyHostFirstPaint?: (token: string) => void }
      SepzokMac?: { notifyHostFirstPaint?: (token: string) => void }
    }
    const android = g.SepzokAndroid
    const token =
      typeof window !== 'undefined' ? window.__sepzokHostBridgeToken?.trim() || '' : ''
    if (android && typeof android.notifyHostFirstPaint === 'function') {
      android.notifyHostFirstPaint(token)
      return
    }
    if (typeof g.SepzokIos?.notifyHostFirstPaint === 'function') {
      g.SepzokIos.notifyHostFirstPaint(token)
      return
    }
    if (typeof g.SepzokMac?.notifyHostFirstPaint === 'function') {
      g.SepzokMac.notifyHostFirstPaint(token)
    }
  } catch {
    /* desktop / missing bridge */
  }
}

/**
 * Android last-frame cold cover may refresh only on the home surface.
 * iOS has no last-frame splash — Android bridge only.
 */
export function notifyNativeHostLastFrameEligible(eligible: boolean): void {
  try {
    const g = globalThis as unknown as {
      SepzokAndroid?: { setHostLastFrameEligible?: (token: string, v: string) => void }
    }
    const bridge = g.SepzokAndroid
    if (!bridge || typeof bridge.setHostLastFrameEligible !== 'function') return
    const token =
      typeof window !== 'undefined' ? window.__sepzokHostBridgeToken?.trim() || '' : ''
    bridge.setHostLastFrameEligible(token, eligible ? '1' : '0')
  } catch {
    /* desktop / missing bridge */
  }
}
