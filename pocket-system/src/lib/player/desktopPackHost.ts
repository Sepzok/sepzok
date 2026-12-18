import { isNativeShell } from '../a2hs.ts'

const OK_PATH = '/__sepzok/pack-installer/ok'
export const PACK_APK_CHANGED = 'sepzap-pack-installer-changed'

let ready = false
let probing: Promise<boolean> | null = null

export function isDesktopPackApkReady(): boolean {
  return ready
}

export function resetDesktopPackApkHostForTests(): void {
  ready = false
  probing = null
}

function canProbe(): boolean {
  if (typeof window === 'undefined') return false
  if (typeof window.location === 'undefined') return false
  try {
    if (isNativeShell()) return false
  } catch {
    return false
  }
  if (window.location.protocol !== 'http:' && window.location.protocol !== 'https:') {
    return false
  }
  return true
}

export async function probeDesktopPackApkHost(): Promise<boolean> {
  if (ready) return true
  if (!canProbe()) return false
  if (probing) return probing
  probing = (async () => {
    try {
      const res = await fetch(OK_PATH, { method: 'GET' })
      const parsed = (await res.json()) as {
        ok?: unknown
        body?: { hasTemplate?: unknown; hasSigner?: unknown }
      }
      ready =
        parsed.ok === true &&
        parsed.body?.hasTemplate === true &&
        parsed.body?.hasSigner === true
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(PACK_APK_CHANGED))
      }
      return ready
    } catch {
      ready = false
      return false
    } finally {
      probing = null
    }
  })()
  return probing
}

export function bindDesktopPackApkHost(): () => void {
  void probeDesktopPackApkHost()
  return () => {}
}

if (typeof window !== 'undefined') {
  void probeDesktopPackApkHost()
}
