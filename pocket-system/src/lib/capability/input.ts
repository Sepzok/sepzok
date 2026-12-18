import { loadSettings } from '../settings'
import { loadOnDeviceLlmPrefs } from '../llm/ondevice/prefs.ts'
import { loadSpeechOnDevicePrefs } from '../speech/speechBridge.generated.ts'
import type { GatewayGrant } from '../gateway/types.ts'
import { RUNTIME_FIELDS } from './centralRegistry.generated.ts'
import type { HostRuntimeInput } from './context.ts'
import type { HostPluginConnectionHint } from './hostPlugins.ts'
import type { RuntimeFieldContext } from './runtimeFieldContext.ts'

let lastConnections: HostPluginConnectionHint[] = []
let lastGrants: GatewayGrant[] = []

export function rememberHostConnections(
  connections: HostPluginConnectionHint[],
): void {
  lastConnections = connections
}

export function rememberGatewayGrants(grants: GatewayGrant[]): void {
  lastGrants = grants
}

export function lastGatewayGrants(): GatewayGrant[] {
  return lastGrants
}

export function lastHostConnections(): HostPluginConnectionHint[] {
  return lastConnections
}

export function collectHostRuntimeInput(
  connections: HostPluginConnectionHint[] = lastConnections,
): HostRuntimeInput {
  const ctx: RuntimeFieldContext = {
    connections,
    settings: loadSettings(),
    speech: loadSpeechOnDevicePrefs(),
    ondevice: loadOnDeviceLlmPrefs(),
  }
  return Object.fromEntries(
    (Object.keys(RUNTIME_FIELDS) as Array<keyof typeof RUNTIME_FIELDS>).map((name) => [
      name,
      (RUNTIME_FIELDS[name] as (value: RuntimeFieldContext) => unknown)(ctx),
    ]),
  ) as HostRuntimeInput
}
