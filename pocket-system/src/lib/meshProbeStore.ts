/**
 * Local slot probes. This module stays free of other imports so engines can
 * register while the mesh bridge is still loading.
 */
const localReadyProbes: Partial<Record<string, () => boolean>> = {}

export function registerLocalHostSlotProbe(slot: string, probe: () => boolean): void {
  localReadyProbes[slot] = probe
}

export function localHostSlotProbeReady(slot: string): boolean {
  return localReadyProbes[slot]?.() === true
}
