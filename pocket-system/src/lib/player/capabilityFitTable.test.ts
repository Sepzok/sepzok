import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import type { CapabilityRequest } from '../../types.ts'
import { loadAllChannels } from '../../../packages/plugin-tools/plugin-roots.mjs'
import {
  CORE_ALWAYS,
  NEVER_IN_PLAYER,
  PLAYER_FIT_CAPABILITY,
} from './capabilityFitTable.ts'
import { PLAYER_TEMPLATE_CAPABILITIES } from './playerTemplateCaps.generated.ts'
import {
  classifyPlayerCapabilityRequest,
  classifyWithProfile,
  playerTemplateCapabilities,
} from './capabilityFit.ts'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../../..')

type CapabilityMap = {
  capabilities: Record<string, { plugin: string | null; kind: string }>
}

function readCapabilityMap(): CapabilityMap {
  return JSON.parse(
    readFileSync(join(repoRoot, 'docs/plugin-contract/capability-map.json'), 'utf8'),
  ) as CapabilityMap
}

function req(connectionId: string): CapabilityRequest {
  return { connectionId, capabilities: ['probe'] }
}

describe('player fit table vs template archive', () => {
  const template = playerTemplateCapabilities()

  it('reads the player template capabilities from the generated archive', () => {
    assert.equal(template, PLAYER_TEMPLATE_CAPABILITIES)
  })

  it('every mapped capability id is a key of the template archive', () => {
    for (const [connectionId, capId] of Object.entries(PLAYER_FIT_CAPABILITY)) {
      assert.ok(
        Object.prototype.hasOwnProperty.call(template, capId),
        `${connectionId} maps to ${capId}, which the template archive does not list`,
      )
    }
  })

  it('CORE_ALWAYS host unit ids are not provided by any capability', () => {
    const map = readCapabilityMap()
    for (const [connectionId, unitId] of Object.entries(CORE_ALWAYS)) {
      assert.equal(
        Object.prototype.hasOwnProperty.call(map.capabilities, unitId),
        false,
        `${connectionId} is in CORE_ALWAYS but ${unitId} is a plugin capability`,
      )
    }
  })

  it('NEVER_IN_PLAYER ids are not in the mapping or CORE_ALWAYS', () => {
    for (const id of NEVER_IN_PLAYER) {
      assert.equal(Object.prototype.hasOwnProperty.call(PLAYER_FIT_CAPABILITY, id), false)
      assert.equal(Object.prototype.hasOwnProperty.call(CORE_ALWAYS, id), false)
    }
  })

  it('NEVER_IN_PLAYER stays unavailable even if the archive were fully on', () => {
    const allOn = Object.fromEntries(Object.keys(template).map((k) => [k, 'on']))
    for (const id of NEVER_IN_PLAYER) {
      assert.equal(classifyWithProfile(req(id), allOn), 'unavailable')
    }
  })

  it('unknown connection ids are unavailable', () => {
    assert.equal(classifyPlayerCapabilityRequest(req('sepzok-not-a-thing')), 'unavailable')
    assert.equal(
      classifyPlayerCapabilityRequest({
        connectionId: 'sepzok-speech',
        capabilities: ['speech_recognize'],
        provider: 'mcp',
      }),
      'unavailable',
    )
  })
})

describe('classifyWithProfile archive flips', () => {
  const base = playerTemplateCapabilities()

  it('a capability switched off becomes unavailable', () => {
    const off = { ...base, 'activity.steps': 'off' }
    assert.equal(classifyWithProfile(req('sepzok-activity'), off), 'unavailable')
  })

  it('a plugin capability switched on becomes local', () => {
    const on = { ...base, 'lan.rooms': 'on' }
    assert.equal(classifyWithProfile(req('sepzap-lan'), on), 'local')
  })

  it('an on-device capability switched on stays needs-setup', () => {
    const on = { ...base, 'ondevice.speech': 'on' }
    assert.equal(classifyWithProfile(req('sepzok-speech'), on), 'needs-setup')
  })

  it('an on-device capability switched off becomes unavailable', () => {
    const off = { ...base, 'ondevice.speech': 'off' }
    assert.equal(classifyWithProfile(req('sepzok-speech'), off), 'unavailable')
  })

  it('CORE_ALWAYS stays local regardless of the archive', () => {
    const none: Record<string, string> = {}
    assert.equal(classifyWithProfile(req('sepzok-media'), none), 'local')
  })
})

describe('player channel manifests agree with capability-map', () => {
  it('every on capability with a plugin has that plugin in the channel', () => {
    const map = readCapabilityMap()
    const problems: string[] = []
    const channels = loadAllChannels({ openRoot: repoRoot }).filter(
      (channel: { tier?: string }) => channel.tier === 'player',
    ) as Array<{
      id: string
      plugins?: string[]
      capabilities?: Record<string, string>
    }>
    assert.ok(channels.length > 0, 'expected at least one player channel manifest')
    for (const channel of channels) {
      const plugins = new Set(channel.plugins ?? [])
      for (const [capId, state] of Object.entries(channel.capabilities ?? {})) {
        if (state !== 'on') continue
        const plugin = map.capabilities[capId]?.plugin
        if (!plugin) continue
        if (!plugins.has(plugin)) {
          problems.push(
            `channel ${channel.id}: capability ${capId} is on but plugin ${plugin} is not listed`,
          )
        }
      }
    }
    assert.deepEqual(problems, [])
  })
})
