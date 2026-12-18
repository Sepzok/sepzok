import { cloudCapNoProvider } from './errors.ts'
import { sepzokOfficialProvider } from './sepzokOfficial.ts'
import type { CloudCapabilityProvider } from './types.ts'

const providers = new Map<string, CloudCapabilityProvider>()
providers.set(sepzokOfficialProvider.id, sepzokOfficialProvider)

let activeId = sepzokOfficialProvider.id

export function registerCloudCapabilityProvider(
  provider: CloudCapabilityProvider,
): void {
  providers.set(provider.id, provider)
}

export function listCloudCapabilityProviders(): CloudCapabilityProvider[] {
  return [...providers.values()]
}

export function setActiveCloudCapabilityProviderId(id: string): void {
  if (!providers.has(id)) {
    throw cloudCapNoProvider()
  }
  activeId = id
}

export function getActiveCloudCapabilityProviderId(): string {
  return activeId
}

export function getActiveCloudCapabilityProvider(): CloudCapabilityProvider {
  const p = providers.get(activeId)
  if (!p) throw cloudCapNoProvider()
  return p
}

export function getCloudCapabilityProvider(
  id: string,
): CloudCapabilityProvider | undefined {
  return providers.get(id)
}
