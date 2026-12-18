import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  applyHostPlugin,
  getRegisteredHostPlugin,
  registerHostPlugin,
  unregisterHostPlugin,
} from '../../../src/lib/capability/context.ts'
import { installChannelSlot } from '../../../src/lib/capability/query.ts'
import { registerCatalogHostPlugin } from '../../../src/lib/capability/hostUnitRegistration.ts'
import { listContributions } from '../../../src/lib/capability/contributions.ts'
import { collectHostRuntimeInput } from '../../../src/lib/capability/input.ts'
import {
  pluginGatedSettingsRouteVisible,
  settingsRedirectForHiddenPage,
} from '../../../src/lib/settings/pluginNavVisibility.ts'
import { hostPlugin as speechCapture, hostRegistration as speechCaptureRegistration } from './host-units/speech-capture.ts'
import { hostPlugin as speechMic, hostRegistration as speechMicRegistration } from './host-units/speech-mic.ts'
import {
  hostPlugin as speechAsrFacade,
  hostRegistration as speechAsrFacadeRegistration,
} from './host-units/speech-asr-facade.ts'

const here = dirname(fileURLToPath(import.meta.url))
const components = join(here, '../../../src/components')
const panel = readFileSync(join(components, 'CapabilityModulesPanel.tsx'), 'utf8')

function registerCaptureStack(): void {
  registerCatalogHostPlugin(speechCapture, speechCaptureRegistration)
  registerCatalogHostPlugin(speechMic, speechMicRegistration)
  registerCatalogHostPlugin(speechAsrFacade, speechAsrFacadeRegistration)
  const capture = getRegisteredHostPlugin('speech-capture')
  if (capture) {
    registerHostPlugin({
      ...capture,
      contributions: [
        ...(capture.contributions ?? []),
        {
          point: 'capability.modulePanel',
          id: 'module-panel:speech-prefer-voice',
          pluginId: 'speech-capture',
          order: 10,
          modulePanel: {
            placement: 'hubTop',
            Section: () => null,
          },
        },
      ],
    })
  }
  applyHostPlugin('speech-capture')
  applyHostPlugin('speech-mic')
  applyHostPlugin('speech-asr-facade')
}

function settingsPages(): string[] {
  const input = collectHostRuntimeInput()
  return listContributions('settings.page', { input }).flatMap((row) => {
    const pageId = row.settingsPage?.pageId
    return pageId ? [pageId] : []
  })
}

describe('speech-capture plugin stack', () => {
  afterEach(() => {
    unregisterHostPlugin('speech-capture')
    unregisterHostPlugin('speech-mic')
    unregisterHostPlugin('speech-asr-facade')
    installChannelSlot(null)
  })

  it('contributes no speech settings pages when capture units are not registered', () => {
    installChannelSlot({ capabilities: {} })
    const pages = settingsPages()
    assert.equal(pages.includes('speech-mic'), false)
    assert.equal(pages.includes('speech-engine'), false)
  })

  it('contributes mic and engine settings when capture stack is registered', () => {
    installChannelSlot({ capabilities: {} })
    registerCaptureStack()
    const pages = settingsPages()
    assert.equal(pages.includes('speech-mic'), true)
    assert.equal(pages.includes('speech-engine'), true)
  })

  it('blocks speech settings routes when capture stack is absent', () => {
    installChannelSlot({ capabilities: {} })
    const input = collectHostRuntimeInput()
    for (const page of ['speech-mic', 'speech-engine', 'speech-emotion-engine'] as const) {
      assert.equal(pluginGatedSettingsRouteVisible(page, input), false)
      assert.equal(settingsRedirectForHiddenPage(page, input) !== null, true)
    }
    assert.equal(
      readFileSync(join(here, 'speechSettingsBody.tsx'), 'utf8').includes(
        'src/components/SpeechSettingsPanel',
      ),
      false,
      'plugin body must not import core SpeechSettingsPanel',
    )
  })

  it('contributes modules hub panels only when capture is applied', () => {
    installChannelSlot({ capabilities: {} })
    const input = collectHostRuntimeInput()
    assert.equal(listContributions('capability.modulePanel', { input }).length, 0)
    registerCaptureStack()
    const rows = listContributions('capability.modulePanel', {
      input: collectHostRuntimeInput(),
    })
    assert.equal(
      rows.some((row) => row.id === 'module-panel:speech-prefer-voice'),
      true,
    )
    assert.match(panel, /listCapabilityModulePanelSections/)
    assert.doesNotMatch(panel, /findSettingsPageBody\('speech-mic'/)
    assert.doesNotMatch(panel, /settings\.speech\.preferInput/)
    assert.doesNotMatch(panel, /settings\.speech\.micLevel/)
    const contribSource = readFileSync(
      join(here, 'modulesHubPanelContributions.ts'),
      'utf8',
    )
    assert.match(contribSource, /module-panel:speech-prefer-voice/)
    assert.match(contribSource, /module-panel:speech-mic/)
    assert.match(contribSource, /ModulesHubPreferVoiceSection/)
    assert.match(contribSource, /ModulesHubMicNavSection/)
  })
})