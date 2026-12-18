import { OFFICIAL_HARNESS_IDS } from './types.ts'

export type AppFlowKind = 'minimal' | 'light' | 'standard'

export const APP_FLOW_PACK_IDS: Record<AppFlowKind, string> = {
  minimal: OFFICIAL_HARNESS_IDS.suite,
  light: OFFICIAL_HARNESS_IDS.standalone,
  standard: OFFICIAL_HARNESS_IDS.app,
}

export function appFlowKindForPackId(
  id: string | undefined,
): AppFlowKind | null {
  if (id === OFFICIAL_HARNESS_IDS.app) return 'standard'
  return null
}

export function isOfficialAppFlowPin(id: string | undefined): boolean {
  return appFlowKindForPackId(id) != null
}

/** Leaving an on-device writer should drop auto MiniCPM app-flow pins. */
export function shouldClearAppFlowPinOnWriterChange(input: {
  prevTransport?: string
  nextTransport?: string
  pin?: string
}): boolean {
  return (
    input.prevTransport === 'ondevice' &&
    (input.nextTransport === 'byok' || input.nextTransport === 'pocket_proxy') &&
    isOfficialAppFlowPin(input.pin)
  )
}

/**
 * Unpinned 做应用面不再按端侧模型自动绑轻量/极简（境内不可用且效果差）。
 * 一律走官方轻应用包；旧钉选仍由 resolve 认。
 */
export function defaultAppFlowForOnDeviceModel(
  _modelId?: string,
): string | null {
  return null
}
