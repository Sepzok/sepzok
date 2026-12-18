import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import type { ComponentType } from 'react'
import {
  listRegisteredOnDeviceEngines,
  type EnginePanelProps,
  type HostContribution,
} from './contributions.ts'
import {
  registerHostPlugin,
  resetHostPluginRuntimeForTests,
  unregisterHostPlugin,
} from './context.ts'
import { resolveActive } from './hostPluginState.ts'

const PLUGIN_ID = 'ondevice-engine-test-fake'

const Panel: ComponentType<EnginePanelProps> = () => null

function engineRow(overrides: Partial<NonNullable<HostContribution['onDeviceEngine']>> = {}): HostContribution {
  return {
    point: 'ondevice.engine',
    id: 'fixture-engine-pack',
    pluginId: PLUGIN_ID,
    order: 7,
    onDeviceEngine: {
      packId: 'fixture-engine-pack',
      modality: 'llm',
      titleKey: 'settings.ondevice.engine',
      installedKey: 'settings.ondevice.engineInstalled',
      removeConfirmKey: 'settings.modules.removeBody',
      openPage: 'modules-item',
      Panel,
      ...overrides,
    },
  }
}

function registerSeam(contributions: HostContribution[]): void {
  registerHostPlugin({
    id: PLUGIN_ID,
    kind: 'capability',
    resolveState: resolveActive,
    space: 'test.ondevice-engine',
    provides: ['test.ondevice-engine'],
    requires: [],
    layer: 'L0',
    titleKey: 'settings.ondevice.engine',
    summaryKey: 'settings.ondevice.engine',
    contributions,
  })
}

afterEach(() => {
  resetHostPluginRuntimeForTests()
})

describe('listRegisteredOnDeviceEngines', () => {
  it('is empty before registration and lists the row with its Panel after', () => {
    assert.deepEqual(listRegisteredOnDeviceEngines(), [])
    registerSeam([engineRow()])
    const rows = listRegisteredOnDeviceEngines()
    assert.equal(rows.length, 1)
    assert.equal(rows[0]?.id, 'fixture-engine-pack')
    assert.equal(rows[0]?.packId, 'fixture-engine-pack')
    assert.equal(rows[0]?.pluginId, PLUGIN_ID)
    assert.equal(rows[0]?.modality, 'llm')
    assert.equal(rows[0]?.openPage, 'modules-item')
    assert.equal(rows[0]?.order, 7)
    assert.equal(rows[0]?.Panel, Panel)
  })

  it('skips a row that has no Panel', () => {
    const broken = engineRow()
    delete (broken.onDeviceEngine as { Panel?: unknown }).Panel
    registerSeam([broken])
    assert.deepEqual(listRegisteredOnDeviceEngines(), [])
  })

  it('clears the rows when the plugin unregisters', () => {
    registerSeam([engineRow()])
    assert.equal(listRegisteredOnDeviceEngines().length, 1)
    unregisterHostPlugin(PLUGIN_ID)
    assert.deepEqual(listRegisteredOnDeviceEngines(), [])
  })
})
