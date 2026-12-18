import { HOST_PLUGIN_EVENT } from './capability/context.ts'
import { listHomeTiers, type ListedHomeTier } from './capability/contributions.ts'
import { collectHostRuntimeInput } from './capability/input.ts'

export function readHomeDeviceTiers(): ListedHomeTier[] {
  return listHomeTiers(collectHostRuntimeInput())
}

/** Applied home.tier rows. Zero means the home shows the local app list only. */
export function homeDeviceTierCount(): number {
  return readHomeDeviceTiers().length
}

export function homeTierPresent(id: string): boolean {
  return readHomeDeviceTiers().some((tier) => tier.id === id)
}

export function subscribeHomeDeviceTiers(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(HOST_PLUGIN_EVENT, onChange)
  return () => window.removeEventListener(HOST_PLUGIN_EVENT, onChange)
}
