import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { pluginSettingsSections } from '../../../packages/plugin-tools/settings-entries.mjs'
import { resolveAssemblyRoot } from '../../../packages/plugin-tools/assembly-root.mjs'
import { settingsRootGroups, type SettingsRootEntryId } from './rootEntries.ts'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../../..')

function flatEntryIds(input: {
  hasDeviceSection: boolean
  advancedVisible: boolean
}): SettingsRootEntryId[] {
  return settingsRootGroups(input).flatMap((group) => group.entries)
}

function advancedVisibleForCapabilities(
  capabilities: Record<string, string> | undefined,
): boolean {
  if (!capabilities) return false
  return (
    capabilities.packApk === 'on' ||
    capabilities['composition.input'] === 'on'
  )
}

async function deviceGroupContributorPluginIds(): Promise<Set<string>> {
  const contributorIds = new Set<string>()
  const pluginsDir = join(repoRoot, 'plugins')
  for (const pluginId of readdirSync(pluginsDir)) {
    if (pluginSettingsSections(pluginsDir, pluginId).length > 0) contributorIds.add(pluginId)
  }
  return contributorIds
}

function listChannelJsonPaths(): string[] {
  const paths: string[] = []
  const openChannels = join(repoRoot, 'channels')
  for (const file of readdirSync(openChannels)) {
    if (file.endsWith('.json')) paths.push(join(openChannels, file))
  }
  const assembly = resolveAssemblyRoot()
  if (assembly) {
    const assemblyChannels = join(assembly, 'channels')
    for (const file of readdirSync(assemblyChannels)) {
      if (file.endsWith('.json')) paths.push(join(assemblyChannels, file))
    }
  }
  return paths.sort()
}

type ChannelDoc = {
  id: string
  plugins?: string[]
  capabilities?: Record<string, string>
}

describe('settingsRootGroups', () => {
  it('never lists the modules hub in the open kernel root menu', () => {
    const source = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), 'rootEntries.ts'),
      'utf8',
    )
    assert.doesNotMatch(source, /['"]modules['"]/)
    for (const combo of [
      { hasDeviceSection: false, advancedVisible: false },
      { hasDeviceSection: true, advancedVisible: true },
    ]) {
      assert.equal(
        flatEntryIds(combo).includes('modules' as SettingsRootEntryId),
        false,
      )
    }
  })

  it('omits conditional groups and keeps entry order for all switch combinations', () => {
    assert.deepEqual(
      flatEntryIds({
        hasDeviceSection: false,
        advancedVisible: false,
      }),
      [
        'language',
        'personalization',
        'ai',
        'privacy',
        'data-privacy',
        'help-feedback',
        'about',
      ],
    )
    assert.deepEqual(
      flatEntryIds({
        hasDeviceSection: true,
        advancedVisible: false,
      }),
      [
        'language',
        'personalization',
        'ai',
        'device-connections',
        'privacy',
        'data-privacy',
        'help-feedback',
        'about',
      ],
    )
    assert.deepEqual(
      flatEntryIds({
        hasDeviceSection: false,
        advancedVisible: true,
      }),
      [
        'language',
        'personalization',
        'ai',
        'privacy',
        'data-privacy',
        'developer-hub',
        'help-feedback',
        'about',
      ],
    )
    assert.deepEqual(
      flatEntryIds({
        hasDeviceSection: true,
        advancedVisible: true,
      }),
      [
        'language',
        'personalization',
        'ai',
        'device-connections',
        'privacy',
        'data-privacy',
        'developer-hub',
        'help-feedback',
        'about',
      ],
    )
  })

  it('matches each channel manifest to contributor scan and capability gates', async () => {
    const contributors = await deviceGroupContributorPluginIds()
    assert.ok(contributors.size >= 1, 'expected at least one devices group contributor')

    for (const channelPath of listChannelJsonPaths()) {
      const channel = JSON.parse(readFileSync(channelPath, 'utf8')) as ChannelDoc
      const plugins = channel.plugins ?? []
      const hasDeviceSection = plugins.some((pluginId) => contributors.has(pluginId))
      const advancedVisible = advancedVisibleForCapabilities(channel.capabilities)
      const entryIds = flatEntryIds({
        hasDeviceSection,
        advancedVisible,
      })

      if (!hasDeviceSection) {
        assert.equal(
          entryIds.includes('device-connections'),
          false,
          `${channel.id}: device-connections must be absent`,
        )
      }

      if (channel.id === 'android-oss-x-release') {
        assert.ok(entryIds.includes('device-connections'))
      }
      if (channel.id === 'android-oss-x-sideload') {
        assert.ok(entryIds.includes('device-connections'))
      }
      if (channel.id === 'web-oss-x') {
        assert.ok(entryIds.includes('device-connections'))
      }
      if (channel.id === 'android-player-oss-x-sideload') {
        assert.equal(entryIds.includes('device-connections'), false)
      }
    }
  })
})