import { resolveWebSearch, watchDeclaredFiber } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'
import { isLocalWebSearchEngine } from '../../../../src/lib/webSearch/engineRegistry.ts'

export const unitContributes = {
  fiberId: 'sepzok-web',
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveWebSearch,
  id: 'web-search',
  kind: 'web-search',
  space: HOST_SPACES.webSearch,
  provides: [HOST_SPACES.webSearch],
  requires: [],
  layer: 'L2',
  titleKey: 'settings.hostPlugin.webSearch.title',
  summaryKey: 'settings.hostPlugin.webSearch.summary',
  readFiberState: (input) =>
    watchDeclaredFiber(resolveWebSearch, { id: 'web-search', kind: 'web-search', fiberId: 'sepzok-web' })(input),
}

export const hostRegistration: HostUnitRegistration = {
  ready(input, gates) {
    return (
      isLocalWebSearchEngine(input.webSearchEngine) ||
      (input.hasCloudSession &&
        input.cloudEnabled &&
        input.preferOfficialCloud !== false &&
        gates.fiberActive(input, 'sepzok-web'))
    )
  },
}