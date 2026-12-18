import {
  formatDirectionMixSeed,
  parseDirectionMixSeed,
  sampleDirectionMixSeeds,
  sampleDirectionNodes,
  type DirectionNode,
  type DirectionTree,
} from './directionTaxonomy/index.ts'

export const IDEA_CLOUD_COUNT = 20

export type IdeaCloudPins = {
  primary: string | null
  helpers: string[]
  /** Catalog trees for primary then helpers (selected leaf nodes). */
  trees?: DirectionTree[]
}

export function ideaCloudLabels(
  nodes: readonly DirectionNode[],
  locale: 'zh-CN' | 'en',
): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const node of nodes) {
    const label = (locale === 'en' ? node.labelEn : node.labelZh).trim()
    const key = label.toLowerCase()
    if (!label || seen.has(key)) continue
    seen.add(key)
    out.push(label)
  }
  return out
}

export function sampleIdeaCloud(opts: {
  locale?: 'zh-CN' | 'en'
  exclude?: readonly string[]
  salt?: number
  count?: number
}): DirectionNode[] {
  return sampleDirectionNodes({
    locale: opts.locale ?? 'zh-CN',
    exclude: opts.exclude,
    salt: opts.salt,
    count: opts.count ?? IDEA_CLOUD_COUNT,
    minDepth: 2,
    maxDepth: 4,
  })
}

export function applyIdeaCloudPin(
  label: string,
  current: IdeaCloudPins,
): IdeaCloudPins {
  const word = label.trim()
  if (!word) return { ...current, helpers: [...current.helpers] }
  const key = word.toLowerCase()
  if (current.primary?.trim().toLowerCase() === key) {
    const helpers = current.helpers.filter((row) => row.trim())
    return {
      primary: helpers[0] ?? null,
      helpers: helpers.slice(1),
    }
  }
  if (current.helpers.some((row) => row.trim().toLowerCase() === key)) {
    return {
      primary: current.primary,
      helpers: current.helpers.filter((row) => row.trim().toLowerCase() !== key),
    }
  }
  if (!current.primary?.trim()) {
    return { primary: word, helpers: [...current.helpers] }
  }
  return {
    primary: current.primary,
    helpers: [...current.helpers, word].slice(0, 3),
  }
}

export function mixSeedForIdeaPins(opts: {
  primary: string | null
  helpers: readonly string[]
  cloud: readonly string[]
  salt?: number
}): string {
  const primary = (opts.primary ?? '').trim()
  const helpers = opts.helpers.map((row) => row.trim()).filter(Boolean)
  const cloud = opts.cloud.map((row) => row.trim()).filter(Boolean)
  if (!primary) {
    return sampleDirectionMixSeeds(cloud, 1, opts.salt ?? 0)[0] ?? ''
  }
  const pool = [primary, ...helpers, ...cloud]
  const sampled = sampleDirectionMixSeeds(pool, 1, opts.salt ?? 0)[0] ?? ''
  const parsed = parseDirectionMixSeed(sampled)
  const filled: string[] = []
  const seen = new Set([primary.toLowerCase()])
  for (const row of [...helpers, ...(parsed?.helpers ?? [])]) {
    const key = row.toLowerCase()
    if (!row || seen.has(key)) continue
    seen.add(key)
    filled.push(row)
    if (filled.length >= 3) break
  }
  return formatDirectionMixSeed({ primary, helpers: filled })
}
