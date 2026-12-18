import type { OfficialTemplateMeta } from './types.ts'

export const DEFAULT_TEMPLATE_VERSION = '1.1.0'

export function app(
  partial: Omit<OfficialTemplateMeta, 'kind' | 'version' | 'studioReference'> & {
    studioReference?: boolean
    version?: string
  },
): OfficialTemplateMeta {
  return {
    kind: 'app',
    version: partial.version ?? DEFAULT_TEMPLATE_VERSION,
    studioReference: partial.studioReference ?? true,
    shelfRole: partial.source === 'builtin' ? 'example' : 'app',
    ...partial,
  }
}
