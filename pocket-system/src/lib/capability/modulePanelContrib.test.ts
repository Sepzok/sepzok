import { resolveActive } from '../capability/hostPluginState.ts'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import type { ComponentType } from 'react'
import {
  applyHostPlugin,
  getRegisteredHostPlugin,
  registerHostPlugin,
  unregisterHostPlugin,
  type HostPluginDefinition,
} from './context.ts'
import {
  listCapabilityModulePanelSections,
  listContributions,
  type CapabilityModulePanelSectionProps,
  type HostContribution,
} from './contributions.ts'
import { collectHostRuntimeInput } from './input.ts'
import type { HostPlugin } from './hostPluginTypes.ts'

const here = dirname(fileURLToPath(import.meta.url))
const components = join(here, '../../components')

const noopSection: ComponentType<CapabilityModulePanelSectionProps> = () => null

const capturePlugin: HostPlugin = {
  resolveState: resolveActive,
  id: 'speech-capture-test-stub',
  kind: 'speech-io',
  space: 'speech.capture',
  provides: [],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.speechCapture.title',
  summaryKey: 'settings.hostPlugin.speechCapture.summary',
}

const panelContributions: HostContribution[] = [
  {
    point: 'capability.modulePanel',
    id: 'module-panel:test-prefer',
    pluginId: 'speech-capture-test-stub',
    order: 10,
    modulePanel: {
      placement: 'hubTop',
      Section: noopSection,
    },
  },
]

describe('capability.modulePanel', () => {
  afterEach(() => {
    unregisterHostPlugin('speech-capture-test-stub')
  })

  it('lists no speech rows when capture module panels are absent', () => {
    const input = collectHostRuntimeInput()
    const panel = readFileSync(join(components, 'CapabilityModulesPanel.tsx'), 'utf8')
    assert.equal(listContributions('capability.modulePanel', { input }).length, 0)
    assert.equal(listCapabilityModulePanelSections(input, 'hubTop').length, 0)
    assert.equal(listCapabilityModulePanelSections(input, 'advanced').length, 0)
    assert.doesNotMatch(panel, /settings\.speech\.preferInput/)
    assert.doesNotMatch(panel, /settings\.speech\.preferPlayback/)
    assert.doesNotMatch(panel, /settings\.speech\.micLevel/)
    assert.match(panel, /listCapabilityModulePanelSections/)
  })

  it('renders contributed sections by placement when a plugin applies', () => {
    registerHostPlugin({
      ...capturePlugin,
      ready: () => true,
      apply: (ctx) => {
        ctx.provide(capturePlugin.space, { id: capturePlugin.id })
      },
      contributions: panelContributions,
    } as HostPluginDefinition)
    applyHostPlugin('speech-capture-test-stub')
    const input = collectHostRuntimeInput()
    const hubTop = listCapabilityModulePanelSections(input, 'hubTop')
    assert.equal(hubTop.length, 1)
    assert.equal(hubTop[0]?.id, 'module-panel:test-prefer')
    assert.equal(getRegisteredHostPlugin('speech-capture-test-stub')?.contributions?.length, 1)
  })
})