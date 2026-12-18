/** Discover / Library shelf chips: platform demos split by capability. */

import { shelfDomainId } from '../createGuide/taxonomyCore.ts'
import { DOMAIN_CHIP_ORDER } from './channelTemplates.ts'

export const PLATFORM_DEMO_GROUPS = [
  'ai',
  'slm',
  'speech',
  'notify',
  'share',
  'device',
  'host',
  'network',
] as const

export type PlatformDemoGroup = (typeof PLATFORM_DEMO_GROUPS)[number]

const SHELF_CHIP_ORDER = [
  'example',
  ...PLATFORM_DEMO_GROUPS,
  ...DOMAIN_CHIP_ORDER,
]

function rankShelfGroups(groups: Iterable<string>): string[] {
  const set = groups instanceof Set ? groups : new Set(groups)
  const rest = [...set].filter((d) => !SHELF_CHIP_ORDER.includes(d)).sort()
  return [...SHELF_CHIP_ORDER.filter((d) => set.has(d)), ...rest]
}

const NOTIFY_IDS = new Set([
  'demo-remind',
  'demo-alert',
  'demo-home-info',
  'demo-wait-pet',
])
const DEVICE_IDS = new Set([
  'demo-mobile-safe',
  'demo-orientation',
  'demo-status-bar',
  'demo-media-pick',
  'demo-camera-preview',
  'demo-activity-steps',
  'demo-device-wake',
  'demo-overlay-modal',
  'demo-app-theme',
])
const SHARE_IDS = new Set([
  'demo-share-receive',
  'demo-share-send',
  'demo-clipboard',
])

export function platformDemoGroup(id: string): PlatformDemoGroup {
  if (id === 'demo-translate' || id.startsWith('demo-ai-')) return 'ai'
  if (
    id === 'demo-decision' ||
    id.startsWith('demo-slm-') ||
    id.startsWith('demo-reply-') ||
    id === 'demo-mine-host-chat'
  ) {
    return 'slm'
  }
  if (
    id.startsWith('demo-speech-') ||
    id === 'demo-mine-host-dictation'
  ) {
    return 'speech'
  }
  if (NOTIFY_IDS.has(id)) return 'notify'
  if (SHARE_IDS.has(id) || id.startsWith('demo-share-')) return 'share'
  if (DEVICE_IDS.has(id)) return 'device'
  if (id === 'demo-lan-room') return 'network'
  return 'host'
}

export function shelfGroupOf(meta: {
  id: string
  domain: string
  source: string
  kind?: string
  shelfRole?: string
}): string {
  if (
    meta.source === 'cloud' &&
    (meta.kind == null || meta.kind === 'app') &&
    meta.shelfRole === 'example'
  ) {
    return 'example'
  }
  if (meta.source === 'builtin' && meta.domain === 'platform') {
    return platformDemoGroup(meta.id)
  }
  return shelfDomainId(meta.domain)
}

/** Row subtitle domain. Online examples stay on their catalog domain so the line is not「示例 · 示例」. */
export function shelfRowDomainOf(meta: {
  id: string
  domain: string
  source: string
  kind?: string
  shelfRole?: string
}): string {
  const group = shelfGroupOf(meta)
  return group === 'example' ? shelfDomainId(meta.domain) : group
}

export function shelfGroupsPresent(
  templates: {
    id: string
    domain: string
    source: string
    kind?: string
    shelfRole?: string
  }[],
): string[] {
  const set = new Set<string>()
  for (const t of templates) {
    set.add(shelfGroupOf(t))
  }
  return rankShelfGroups(set)
}

export function groupByShelfGroup<
  T extends {
    id: string
    domain: string
    source: string
    kind?: string
    shelfRole?: string
  },
>(templates: T[]): { group: string; items: T[] }[] {
  const buckets = new Map<string, T[]>()
  const seen: string[] = []
  for (const item of templates) {
    const group = shelfGroupOf(item)
    let list = buckets.get(group)
    if (!list) {
      list = []
      buckets.set(group, list)
      seen.push(group)
    }
    list.push(item)
  }
  return rankShelfGroups(seen).map((group) => ({
    group,
    items: buckets.get(group)!,
  }))
}
