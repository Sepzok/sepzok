import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const pocketRoot = join(dirname(fileURLToPath(import.meta.url)), '../../../')
const assemblyRoot = (process.env.SEPZOK_ASSEMBLY_ROOT || '').trim()

function usePlayerIntlBundle(): void {
  if (!assemblyRoot) return
  process.env.SEPZOK_HOST_INDEX = join(
    assemblyRoot,
    'generated/host-bundles/hostPlugins.bundle-player-intl.generated.ts',
  )
}

describe('speech-tts-system plugin', {
  skip: assemblyRoot ? false : 'Set SEPZOK_ASSEMBLY_ROOT to the assembly checkout.',
}, () => {
  beforeEach(() => {
    usePlayerIntlBundle()
  })

  afterEach(async () => {
    const { unregisterHostPlugin } = await import(
      '../../../src/lib/capability/context.ts'
    )
    const { installChannelSlot } = await import('../../../src/lib/capability/query.ts')
    const { SPEECH_TTS_SYSTEM_ID } = await import('../../../src/lib/speech/ondevice/ids.ts')
    const { saveSpeechOnDevicePrefs } = await import('../../ondevice-engine-sherpa/web/ondevice/prefs.ts')
    unregisterHostPlugin('speech-synthesis')
    unregisterHostPlugin(SPEECH_TTS_SYSTEM_ID)
    installChannelSlot(null)
    saveSpeechOnDevicePrefs({
      speechTtsPluginId: SPEECH_TTS_SYSTEM_ID,
      pinLocalTts: false,
    })
  })

  it('hides speech synthesis when the capability switch is off', async () => {
    usePlayerIntlBundle()
    const { createByokProvider, projectLegacyFields } = await import(
      '../../../src/lib/llm/aiProviders.ts'
    )
    const { configSetsFromEffortBindings } = await import('../../../src/lib/llm/configSets.ts')
    const { aiHubPurposeRows } = await import('../../../src/lib/llm/aiHubPurposes.ts')
    const { listCapabilityModules } = await import(
      '../../../src/lib/capability/modules/registry.ts'
    )
    const { registerCatalogHostPlugin } = await import(
      '../../../src/lib/capability/hostUnitRegistration.ts'
    )
    const { installChannelSlot } = await import('../../../src/lib/capability/query.ts')
    const { SPEECH_TTS_SYSTEM_ID } = await import('../../../src/lib/speech/ondevice/ids.ts')
    const {
      hostPlugin: synthesisPlugin,
      hostRegistration: synthesisRegistration,
    } = await import('../../speech-synthesis/web/host-units/speech-synthesis.ts')
    const { hostPlugin, hostRegistration } = await import('./host-units/speech-tts-system.ts')

    const providers = [createByokProvider({ name: '测试 BYOK' })]
    const effortBindings = {
      turbo: { providerId: providers[0]!.id, modelId: providers[0]!.models[0]!.id },
      standard: { providerId: providers[0]!.id, modelId: providers[0]!.models[0]!.id },
      siege: { providerId: providers[0]!.id, modelId: providers[0]!.models[0]!.id },
      uncapped: { providerId: providers[0]!.id, modelId: providers[0]!.models[0]!.id },
    }
    const settings = {
      providers,
      effortBindings,
      configSets: configSetsFromEffortBindings(effortBindings),
      ...projectLegacyFields({ providers, effortBindings }),
    }

    installChannelSlot({ capabilities: { 'speech.synthesis': 'off' } })
    registerCatalogHostPlugin(synthesisPlugin, synthesisRegistration)
    registerCatalogHostPlugin(hostPlugin, hostRegistration)
    assert.equal(
      aiHubPurposeRows(settings).map((row) => row.capability).includes('speech_synthesis'),
      false,
    )
    assert.equal(
      listCapabilityModules().some((mod) => mod.id === SPEECH_TTS_SYSTEM_ID),
      false,
    )
  })

  it('shows speech synthesis and wires the system TTS backend when enabled', async () => {
    usePlayerIntlBundle()
    const { createByokProvider, projectLegacyFields } = await import(
      '../../../src/lib/llm/aiProviders.ts'
    )
    const { configSetsFromEffortBindings } = await import('../../../src/lib/llm/configSets.ts')
    const { aiHubPurposeRows } = await import('../../../src/lib/llm/aiHubPurposes.ts')
    const { listCapabilityModules } = await import(
      '../../../src/lib/capability/modules/registry.ts'
    )
    const { registerCatalogHostPlugin } = await import(
      '../../../src/lib/capability/hostUnitRegistration.ts'
    )
    const { installChannelSlot } = await import('../../../src/lib/capability/query.ts')
    const { SPEECH_TTS_SYSTEM_ID } = await import('../../../src/lib/speech/ondevice/ids.ts')
    const {
      hostPlugin: synthesisPlugin,
      hostRegistration: synthesisRegistration,
    } = await import('../../speech-synthesis/web/host-units/speech-synthesis.ts')
    const { hostPlugin, hostRegistration } = await import('./host-units/speech-tts-system.ts')

    const providers = [createByokProvider({ name: '测试 BYOK' })]
    const effortBindings = {
      turbo: { providerId: providers[0]!.id, modelId: providers[0]!.models[0]!.id },
      standard: { providerId: providers[0]!.id, modelId: providers[0]!.models[0]!.id },
      siege: { providerId: providers[0]!.id, modelId: providers[0]!.models[0]!.id },
      uncapped: { providerId: providers[0]!.id, modelId: providers[0]!.models[0]!.id },
    }
    const settings = {
      providers,
      effortBindings,
      configSets: configSetsFromEffortBindings(effortBindings),
      ...projectLegacyFields({ providers, effortBindings }),
    }

    installChannelSlot({ capabilities: { 'speech.synthesis': 'on' } })
    registerCatalogHostPlugin(synthesisPlugin, synthesisRegistration)
    registerCatalogHostPlugin(hostPlugin, hostRegistration)
    assert.equal(
      aiHubPurposeRows(settings).map((row) => row.capability).includes('speech_synthesis'),
      true,
    )
    assert.equal(
      listCapabilityModules().some((mod) => mod.id === SPEECH_TTS_SYSTEM_ID),
      true,
    )
  })
})