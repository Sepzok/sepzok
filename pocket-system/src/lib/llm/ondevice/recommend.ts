import { ONDEVICE_MODELS, type OnDeviceModelEntry } from './catalog.ts'

export type OnDeviceDeviceFit = {
  abi?: string
  totalRamMb?: number
  availMb?: number
}

export function isArm64Abi(abi: string | undefined): boolean {
  if (!abi) return true
  const lower = abi.toLowerCase()
  if (lower.includes('arm64') || lower.includes('aarch64')) return true
  return lower.includes('x64') || lower.includes('x86_64') || lower.includes('amd64')
}

export function recommendOnDeviceModels(
  fit: OnDeviceDeviceFit = {},
): OnDeviceModelEntry[] {
  if (fit.abi && !isArm64Abi(fit.abi)) return []
  const ram = fit.totalRamMb ?? 0
  return ONDEVICE_MODELS.filter((m) => {
    if (ram > 0 && ram < m.minTotalRamMb) return false
    return true
  })
}

export function primaryRecommendedModel(
  fit: OnDeviceDeviceFit = {},
): OnDeviceModelEntry | undefined {
  const list = recommendOnDeviceModels(fit)
  if (!list.length) return undefined
  const ram = fit.totalRamMb ?? 0
  if (ram > 0 && ram < 6000) {
    return list.find((m) => m.minTotalRamMb <= 4096) || list[0]
  }
  return list[0]
}
