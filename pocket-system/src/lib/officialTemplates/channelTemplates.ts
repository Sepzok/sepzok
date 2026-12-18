import type { OfficialAppMeta } from '../cloud/index.ts'
import { DOMAIN_CHIP_ORDER as TAXONOMY_DOMAIN_CHIP_ORDER } from '../createGuide/taxonomyCore.ts'
import { listBuiltinOfficialTemplates } from './resolve.ts'
import type { OfficialTemplateMeta } from './types.ts'

export type OfficialShelfCategory = 'apps' | 'layouts' | 'looks' | 'scenes'
export type OfficialSourceFilter = 'builtin' | 'cloud'

/**
 * Product Discover / Library shelf for official templates.
 * Off until templates are reorganized (technical / capability demos).
 * Studio Agent `list_official_templates` keeps working; only the human shelf is gated.
 */
export function isOfficialBuiltinShelfEnabled(): boolean {
  return false
}

export function categoryKinds(
  category: OfficialShelfCategory,
): OfficialTemplateMeta['kind'][] {
  if (category === 'apps') return ['app', 'domain']
  if (category === 'layouts') return ['home']
  if (category === 'looks') return ['skin']
  return ['scene']
}

/**
 * Templates for Discover / Library builtin channel.
 * Official cloud shelf is retired; samples live in vendor/sepzok-samples.
 */
export function listOfficialTemplatesForChannel(opts: {
  sourceFilter: OfficialSourceFilter
  category: OfficialShelfCategory
  allowHeavy: boolean
  cloudOn: boolean
  cloudApps?: OfficialAppMeta[]
}): OfficialTemplateMeta[] {
  if (!isOfficialBuiltinShelfEnabled()) return []

  const kinds = categoryKinds(opts.category)
  const { sourceFilter } = opts

  if (sourceFilter === 'cloud') return []

  return listBuiltinOfficialTemplates({
    includeHeavy: true,
    kind: kinds,
  }).filter((x) => x.source === 'builtin')
}

export const DOMAIN_CHIP_ORDER = [...TAXONOMY_DOMAIN_CHIP_ORDER]

export function domainsPresent(templates: OfficialTemplateMeta[]): string[] {
  const set = new Set<string>()
  for (const t of templates) {
    if (t.domain) set.add(t.domain)
  }
  const rest = [...set].filter((d) => !DOMAIN_CHIP_ORDER.includes(d)).sort()
  return [
    ...DOMAIN_CHIP_ORDER.filter((d) => set.has(d)),
    ...rest,
  ]
}
