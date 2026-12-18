import type { CapabilityState } from '../capability/query.ts'

/** Open and test builds: every commercial capability cell reads as off. */
export function commercialCapabilityState(_id: string): CapabilityState {
  return 'off'
}

export function commercialCapabilityOn(_id: string): boolean {
  return false
}