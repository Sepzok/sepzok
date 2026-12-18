import {
  getRegisteredHostPlugin,
  registerHostPlugin,
  type HostPluginDefinition,
} from '../../../src/lib/capability/context.ts'
import type { HostContribution } from '../../../src/lib/capability/contributions.ts'
import { speechCaptureModulePanelContributions } from './modulesHubPanelContributions.ts'

function contributionKey(point: string, id: string): string {
  return `${point}\0${id}`
}

function mergeContributions(
  ...lists: Array<HostContribution[] | undefined>
): HostContribution[] {
  const merged = new Map<string, HostContribution>()
  for (const list of lists) {
    if (!list) continue
    for (const row of list) {
      const key = contributionKey(row.point, row.id)
      if (!merged.has(key)) merged.set(key, row)
    }
  }
  return [...merged.values()]
}

export function registerSpeechCaptureModulePanels(): void {
  const plugin = getRegisteredHostPlugin('speech-capture')
  if (!plugin) return
  const contributions = mergeContributions(
    plugin.contributions,
    speechCaptureModulePanelContributions,
  )
  registerHostPlugin({
    ...plugin,
    contributions,
  } as HostPluginDefinition)
}