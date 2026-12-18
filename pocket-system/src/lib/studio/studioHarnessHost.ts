import { injectHostSpace } from '../capability/context.ts'
import { HOST_SPACES } from '../capability/hostPlugins.ts'
import type { StudioHarnessFacade } from './studioHarnessTypes.ts'

export type { StudioHarnessFacade, StudioHarnessRunOptions } from './studioHarnessTypes.ts'
export { STUDIO_HARNESS_FACADE_ID } from './studioHarnessTypes.ts'

export function studioHarnessFacade(): StudioHarnessFacade | undefined {
  return injectHostSpace<StudioHarnessFacade>(HOST_SPACES.studioHarness)
}

export function syncCommunityHarnessBackends(): void {
  studioHarnessFacade()?.syncCommunityBackends()
}