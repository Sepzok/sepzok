/**
 * Bake-side trim for __CHANNEL_CAPABILITIES__. Overseas packages must not
 * carry the full capability table with domestic ids as 'off' entries.
 * Absence already means 'off' at query time (see capabilityState), so only
 * 'on' / 'stub' entries are kept.
 */

export function enabledBakedCapabilities(
  capabilities: Record<string, string>,
): Record<string, string> {
  const enabled: Record<string, string> = {}
  for (const [id, state] of Object.entries(capabilities)) {
    if (state === 'on' || state === 'stub') enabled[id] = state
  }
  return enabled
}
