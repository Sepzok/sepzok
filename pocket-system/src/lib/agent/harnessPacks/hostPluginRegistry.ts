import { canonicalizeOfficialHarnessId } from './officialIds.ts'

const HARNESS_PACK_HOST_PLUGIN = new Map<string, string>()

export function registerHarnessPackHostPlugin(
  harnessId: string,
  pluginId: string,
): void {
  const canonical = canonicalizeOfficialHarnessId(harnessId)
  const prev = HARNESS_PACK_HOST_PLUGIN.get(canonical)
  if (prev && prev !== pluginId) {
    throw new Error(`harness pack host plugin conflict for ${canonical}`)
  }
  HARNESS_PACK_HOST_PLUGIN.set(canonical, pluginId)
}

export function harnessPackHostPluginId(harnessId: string): string | undefined {
  return HARNESS_PACK_HOST_PLUGIN.get(canonicalizeOfficialHarnessId(harnessId))
}

export function resetHarnessPackHostPluginRegistryForTests(): void {
  HARNESS_PACK_HOST_PLUGIN.clear()
}