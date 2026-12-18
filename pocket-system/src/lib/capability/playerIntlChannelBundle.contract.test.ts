import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'

const assemblyRoot = (process.env.SEPZOK_ASSEMBLY_ROOT || '').trim()

function readJson<T>(path: string): T {
  assert.ok(existsSync(path), `missing ${path}`)
  return JSON.parse(readFileSync(path, 'utf8')) as T
}

function parseBundledChannelPlugins(bundleSource: string): readonly string[] | null {
  const match = bundleSource.match(
    /export const BUNDLED_CHANNEL_PLUGINS: readonly string\[\] \| null = (null|\[[^\]]*\])/,
  )
  assert.ok(match, 'BUNDLED_CHANNEL_PLUGINS export missing')
  if (match[1] === 'null') return null
  return JSON.parse(match[1].replace(/'/g, '"')) as string[]
}

function sorted(ids: string[]): string[] {
  return [...ids].sort((a, b) => a.localeCompare(b))
}

describe('android-player-intl-sideload channel ↔ bundle index', {
  skip: assemblyRoot ? false : 'Set SEPZOK_ASSEMBLY_ROOT to the assembly checkout.',
}, () => {
  it('channel manifest matches bundle-plugins and host bundle export', () => {
    const channelPath = join(assemblyRoot, 'channels/android-player-intl-sideload.json')
    const channel = readJson<{
      plugins: string[]
      capabilities: Record<string, 'on' | 'off'>
    }>(channelPath)

    assert.equal(channel.capabilities['speech.synthesis'], 'on')
    assert.ok(channel.plugins.includes('speech-tts-system'))
    assert.ok(channel.plugins.includes('speech-synthesis'))

    const bundleTable = readJson<Record<string, string[]>>(
      join(assemblyRoot, 'generated/host-bundles/bundle-plugins.json'),
    )
    const bundlePlugins = bundleTable['player-intl']
    assert.ok(bundlePlugins, 'bundle-plugins.json missing player-intl')
    assert.deepEqual(sorted(channel.plugins), sorted(bundlePlugins))

    const bundleSource = readFileSync(
      join(assemblyRoot, 'generated/host-bundles/hostPlugins.bundle-player-intl.generated.ts'),
      'utf8',
    )
    const bundled = parseBundledChannelPlugins(bundleSource)
    assert.ok(bundled)
    assert.deepEqual(sorted([...bundled]), sorted(channel.plugins))
  })

  it('android-intl-sideload without system TTS keeps speech.synthesis off', () => {
    const channelPath = join(assemblyRoot, 'channels/android-intl-sideload.json')
    const channel = readJson<{
      plugins: string[]
      capabilities: Record<string, 'on' | 'off'>
    }>(channelPath)

    assert.equal(channel.capabilities['speech.synthesis'], 'off')
    assert.equal(channel.plugins.includes('speech-tts-system'), false)

    const bundleTable = readJson<Record<string, string[]>>(
      join(assemblyRoot, 'generated/host-bundles/bundle-plugins.json'),
    )
    const bundlePlugins = bundleTable['full-intl']
    assert.ok(bundlePlugins)
    assert.equal(bundlePlugins.includes('speech-tts-system'), false)
  })
})