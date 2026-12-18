import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveActive } from './hostPluginState.ts'
import {
  listRegisteredAiSources,
  type HostContribution,
} from './contributions.ts'
import {
  isHostPluginApplied,
  registerHostPlugin,
  resetHostPluginRuntimeForTests,
  unregisterHostPlugin,
} from './context.ts'

const PLUGIN_ID = 'ai-source-test-fake'

function registerSeam(contributions: HostContribution[]): void {
  registerHostPlugin({
    id: PLUGIN_ID,
    kind: 'capability',
    resolveState: resolveActive,
    space: 'test.ai-source',
    provides: ['test.ai-source'],
    requires: [],
    layer: 'L0',
    titleKey: 'test.ai.source',
    summaryKey: 'test.ai.source',
    contributions,
  })
}

afterEach(() => {
  resetHostPluginRuntimeForTests()
})

describe('listRegisteredAiSources', () => {
  it('lists ai.source rows on register and clears them on unregister', () => {
    assert.deepEqual(listRegisteredAiSources(), [])
    registerSeam([
      {
        point: 'ai.source',
        id: 'fixture-byok',
        pluginId: PLUGIN_ID,
        order: 5,
        aiSource: {
          kind: 'byok',
          titleKey: 'settings.ai.channel.byok',
        },
      },
    ])
    const rows = listRegisteredAiSources()
    assert.equal(isHostPluginApplied(PLUGIN_ID), false)
    assert.equal(rows.length, 1)
    assert.equal(rows[0]?.id, 'fixture-byok')
    assert.equal(rows[0]?.pluginId, PLUGIN_ID)
    assert.equal(rows[0]?.kind, 'byok')
    assert.equal(rows[0]?.titleKey, 'settings.ai.channel.byok')
    assert.equal(rows[0]?.order, 5)
    unregisterHostPlugin(PLUGIN_ID)
    assert.deepEqual(listRegisteredAiSources(), [])
  })

  it('drops an ai.source row whose kind is not a known source', () => {
    registerSeam([
      {
        point: 'ai.source',
        id: 'fixture-unknown',
        pluginId: PLUGIN_ID,
        order: 1,
        aiSource: {
          kind: 'mesh' as 'byok',
          titleKey: 'settings.ai.channel.byok',
        },
      },
    ])
    assert.deepEqual(listRegisteredAiSources(), [])
  })
})

describe('ai.source registration sites', () => {
  const here = dirname(fileURLToPath(import.meta.url))

  function source(rel: string): string {
    return readFileSync(join(here, rel), 'utf8')
  }

  it('registers the three sources on the plugins that actually register', () => {
    const cloud = readFileSync(
      join(here, '../../../plugins/cloud-api/web/registerCloudApi.ts'),
      'utf8',
    )
    const byok = readFileSync(
      join(here, '../../../plugins/ai-access-byok/web/registerLlmChatFacade.ts'),
      'utf8',
    )
    const ondevice = readFileSync(
      join(here, '../../../plugins/ondevice-engine-llamacpp/web/registerLlmOnDevice.ts'),
      'utf8',
    )
    assert.match(cloud, /kind: 'pocket_official'/)
    assert.match(byok, /kind: 'byok'/)
    assert.match(ondevice, /kind: 'ondevice'/)
    assert.doesNotMatch(source('kernel-host-units/cloud-api-facade.ts'), /ai\.source/)
    assert.doesNotMatch(
      source('../../../plugins/ai-access-byok/web/host-units/llm-local.ts'),
      /ai\.source/,
    )
    assert.doesNotMatch(
      source(
        '../../../plugins/ondevice-engine-llamacpp/web/host-units/llm-ondevice-llamacpp.ts',
      ),
      /ai\.source/,
    )
  })
})