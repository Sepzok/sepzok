import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { resetHostPluginRuntimeForTests } from '../context.ts'
import { registerChannelRegistrars } from '../registrars.assembled.ts'
import { installChannelSlot } from '../query.ts'
import { LLM_ENGINE_PACK_ID } from '../../llm/ondevice/engine.ts'
import { SPEECH_ENGINE_PACK_ID } from '../../../../plugins/ondevice-engine-sherpa/web/ondevice/engine.ts'
import { IMAGE_ENGINE_PACK_ID } from '../../image/ondevice/engine.ts'
import { IMAGE_ONDEVICE_FAST_ID } from '../../image/ondevice/ids.ts'
import { loadOnDeviceImagePrefs } from '../../image/ondevice/prefs.ts'
import { OCR_ENGINE_PACK_ID } from '../../ocr/ondevice/engine.ts'
import { OCR_ONDEVICE_ZH_ID } from '../../ocr/ondevice/ids.ts'
import { loadOnDeviceOcrPrefs } from '../../ocr/ondevice/prefs.ts'
import {
  ONDEVICE_MODEL_QWEN35_08B_ID,
  ONDEVICE_MODEL_SMOLLM_135M_ID,
} from '../../llm/ondevice/ids.ts'
import {
  loadOnDeviceLlmPrefs,
  markOnDeviceModelInstalled,
} from '../../llm/ondevice/prefs.ts'
import { loadSettings, saveSettings } from '../../settings.ts'
import {
  SPEECH_ASR_CLOUD_ID,
  SPEECH_ASR_ONDEVICE_ZH_ID,
  SPEECH_TTS_CLOUD_ID,
  SPEECH_TTS_ONDEVICE_XIAOYA_ID,
  SPEECH_TTS_SYSTEM_ID,
} from '../../speech/ondevice/ids.ts'
import {
  loadSpeechOnDevicePrefs,
  markSpeechPackInstalled,
  saveSpeechOnDevicePrefs,
} from '../../../../plugins/ondevice-engine-sherpa/web/ondevice/prefs.ts'
import { VIDEO_EDIT_MODULE_ID } from '../../video/edit.ts'
import { LLM_ONLINE_MODULE_ID } from './ids.ts'
import { OFFICIAL_CAPABILITY_MODULES } from './official.ts'
import { pluginCapabilityModuleVisible } from './pluginModules.assembled.ts'
import {
  getCapabilityModule,
  isCapabilityModuleEnabled,
  isCapabilityModuleInstalled,
  listCapabilityModules,
  subscribeCapabilityModules,
  moduleNeedsSignIn,
  noteModuleInstalled,
  registerCapabilityModule,
  resetCapabilityModulesForTests,
  setModuleEnabled,
  uninstallModule,
  unregisterCapabilityModule,
} from './registry.ts'

const mem = new Map<string, string>()

function installStorage(): void {
  mem.clear()
  const loc = globalThis as { location?: { origin: string; href: string } }
  if (!loc.location) {
    loc.location = { origin: 'http://127.0.0.1', href: 'http://127.0.0.1/' }
  }
  ;(globalThis as { localStorage?: Storage }).localStorage = {
    get length() {
      return mem.size
    },
    clear() {
      mem.clear()
    },
    getItem(key: string) {
      return mem.has(key) ? mem.get(key)! : null
    },
    setItem(key: string, value: string) {
      mem.set(key, value)
    },
    removeItem(key: string) {
      mem.delete(key)
    },
    key() {
      return null
    },
  } as Storage
}

import { hostRegistration as speechCaptureRegistration } from '../../../../plugins/speech-capture/web/host-units/speech-capture.ts'
import { hostRegistration as speechSynthesisRegistration } from '../../../../plugins/speech-synthesis/web/host-units/speech-synthesis.ts'
import { hostRegistration as speechTtsSystemRegistration } from '../../../../plugins/speech-tts-system/web/host-units/speech-tts-system.ts'

function installSpeechPluginModules(): void {
  speechCaptureRegistration.install?.()
  speechSynthesisRegistration.install?.()
  speechTtsSystemRegistration.install?.()
}

function registerLlmOnlineCapabilityModuleForTests(): void {
  registerCapabilityModule({
    id: LLM_ONLINE_MODULE_ID,
    slot: 'llm',
    titleKey: 'settings.modules.llmOnline',
    install: 'none',
    source: 'runtime',
    needsSignIn: true,
  })
}

function installOnDeviceSpeechAndLlmCapabilityModules(): void {
  installChannelSlot({
    capabilities: {
      'ondevice.speech': 'on',
      'ondevice.llm': 'on',
    },
  })
  registerChannelRegistrars()
}

describe('capability modules registry', { concurrency: false }, () => {
  beforeEach(() => {
    installStorage()
    resetCapabilityModulesForTests()
    installSpeechPluginModules()
    installOnDeviceSpeechAndLlmCapabilityModules()
    registerLlmOnlineCapabilityModuleForTests()
  })
  afterEach(() => {
    mem.clear()
    resetHostPluginRuntimeForTests()
    installChannelSlot(null)
    resetCapabilityModulesForTests()
  })

  it('keeps OFFICIAL_CAPABILITY_MODULES empty in the open tree', () => {
    assert.deepEqual(OFFICIAL_CAPABILITY_MODULES, [])
    const here = dirname(fileURLToPath(import.meta.url))
    const official = readFileSync(join(here, 'official.ts'), 'utf8')
    assert.doesNotMatch(official, /LLM_ONLINE_MODULE_ID|llm-online/)
    assert.doesNotMatch(official, /onDeviceSpeechModules|ONDEVICE_IMPORTED_MODEL_ID/)
    assert.doesNotMatch(official, /speech-asr-ondevice|speech-tts-ondevice/)
  })

  it('lists official ids and hides engine packs', () => {
    const ids = listCapabilityModules({ includeHidden: true }).map((m) => m.id)
    assert.ok(ids.includes(SPEECH_ASR_CLOUD_ID))
    assert.ok(ids.includes(SPEECH_ASR_ONDEVICE_ZH_ID))
    assert.ok(ids.includes('speech-asr-ondevice-light'))
    assert.ok(ids.includes('speech-asr-ondevice-multilang'))
    assert.ok(ids.includes(SPEECH_TTS_CLOUD_ID))
    assert.ok(ids.includes(SPEECH_TTS_ONDEVICE_XIAOYA_ID))
    assert.ok(ids.includes('speech-tts-ondevice-quality'))
    assert.ok(ids.includes('speech-tts-ondevice-express'))
    assert.ok(ids.includes('speech-tts-ondevice-instruct'))
    assert.ok(ids.includes(LLM_ONLINE_MODULE_ID))
    assert.ok(ids.includes(ONDEVICE_MODEL_QWEN35_08B_ID))
    assert.ok(ids.includes('qwen35-2b'))
    assert.ok(ids.includes('qwen35-4b'))
    assert.ok(ids.includes('qwen35-9b'))
    assert.ok(ids.includes('minicpm5-2b'))
    assert.ok(ids.includes(ONDEVICE_MODEL_SMOLLM_135M_ID))
    assert.ok(ids.includes(IMAGE_ONDEVICE_FAST_ID))
    const image = getCapabilityModule(IMAGE_ONDEVICE_FAST_ID)
    assert.equal(image?.slot, 'image')
    assert.equal(image?.install, 'pack')
    assert.ok(image?.dependsOnPackIds?.includes(IMAGE_ENGINE_PACK_ID))
    assert.ok(ids.includes(OCR_ONDEVICE_ZH_ID))
    const ocr = getCapabilityModule(OCR_ONDEVICE_ZH_ID)
    assert.equal(ocr?.slot, 'ocr')
    assert.equal(ocr?.install, 'pack')
    assert.ok(ocr?.dependsOnPackIds?.includes(OCR_ENGINE_PACK_ID))
    const video = getCapabilityModule(VIDEO_EDIT_MODULE_ID)
    assert.equal(video?.slot, 'video')
    assert.equal(video?.install, 'none')
    assert.equal(isCapabilityModuleInstalled(video!), true)
    assert.equal(isCapabilityModuleEnabled(video!), true)
    setModuleEnabled(VIDEO_EDIT_MODULE_ID, false)
    assert.equal(isCapabilityModuleEnabled(video!), true)
    const asr = getCapabilityModule(SPEECH_ASR_ONDEVICE_ZH_ID)
    assert.ok(asr?.dependsOnPackIds?.includes(SPEECH_ENGINE_PACK_ID))
    const qwen = getCapabilityModule(ONDEVICE_MODEL_QWEN35_08B_ID)
    assert.ok(qwen?.dependsOnPackIds?.includes(LLM_ENGINE_PACK_ID))
    assert.equal(ids.includes(OCR_ENGINE_PACK_ID), false)
    assert.equal(ids.includes('speech-engine-ondevice'), false)
    assert.equal(ids.includes('llm-engine-ondevice'), false)
    assert.equal(ids.includes('speech-engine-ondevice-wasm'), false)
    assert.equal(ids.includes('speech-emotion-engine-ondevice'), false)
    assert.equal(ids.includes('image-engine-ondevice'), false)
    assert.equal(ids.includes('needle2'), false)
    assert.equal(
      listCapabilityModules({ includeHidden: true }).some(
        (m) => m.slot === 'image' && m.install === 'none',
      ),
      false,
    )
  })

  it('enables local ASR exclusively and pins it', () => {
    markSpeechPackInstalled(SPEECH_ASR_ONDEVICE_ZH_ID, { select: false })
    setModuleEnabled(SPEECH_ASR_ONDEVICE_ZH_ID, true)
    const zh = getCapabilityModule(SPEECH_ASR_ONDEVICE_ZH_ID)!
    const cloud = getCapabilityModule(SPEECH_ASR_CLOUD_ID)!
    assert.equal(isCapabilityModuleEnabled(zh), true)
    assert.equal(isCapabilityModuleEnabled(cloud), false)
    assert.equal(loadSpeechOnDevicePrefs().pinLocalAsr, true)
    setModuleEnabled(SPEECH_ASR_CLOUD_ID, true)
    assert.equal(isCapabilityModuleEnabled(cloud), true)
    assert.equal(isCapabilityModuleEnabled(zh), false)
    assert.equal(loadSpeechOnDevicePrefs().pinLocalAsr, false)
  })

  it('turns a speech slot off without normalizing back to cloud', () => {
    setModuleEnabled(SPEECH_ASR_CLOUD_ID, true)
    setModuleEnabled(SPEECH_ASR_CLOUD_ID, false)
    const prefs = loadSpeechOnDevicePrefs()
    assert.equal(prefs.speechAsrPluginId, '')
    assert.equal(prefs.pinLocalAsr, false)
    saveSpeechOnDevicePrefs({ speechAsrPluginId: prefs.speechAsrPluginId })
    assert.equal(loadSpeechOnDevicePrefs().speechAsrPluginId, '')
  })

  it('installs without enabling and uninstall keeps the slot off', () => {
    noteModuleInstalled(SPEECH_ASR_ONDEVICE_ZH_ID)
    assert.equal(isCapabilityModuleInstalled(getCapabilityModule(SPEECH_ASR_ONDEVICE_ZH_ID)!), true)
    assert.equal(loadSpeechOnDevicePrefs().speechAsrPluginId, SPEECH_ASR_CLOUD_ID)
    assert.equal(loadSpeechOnDevicePrefs().pinLocalAsr, false)
    setModuleEnabled(SPEECH_ASR_ONDEVICE_ZH_ID, true)
    uninstallModule(SPEECH_ASR_ONDEVICE_ZH_ID)
    const prefs = loadSpeechOnDevicePrefs()
    assert.equal(prefs.speechAsrPluginId, '')
    assert.equal(prefs.installedPackIds.includes(SPEECH_ASR_ONDEVICE_ZH_ID), false)
    assert.equal(isCapabilityModuleEnabled(getCapabilityModule(SPEECH_ASR_CLOUD_ID)!), false)
  })

  it('rejects uninstalling cloud modules', () => {
    assert.throws(() => uninstallModule(SPEECH_ASR_CLOUD_ID))
    assert.throws(() => uninstallModule(LLM_ONLINE_MODULE_ID))
  })

  it('installs packs through the shared download queue so engines enqueue first', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const src = readFileSync(join(here, 'registry.ts'), 'utf8')
    assert.match(src, /queueOnDevicePackDownload/)
    assert.doesNotMatch(src, /startOnDevicePackDownload/)
  })

  it('refuses to enable an uninstalled pack', () => {
    assert.throws(() => setModuleEnabled(SPEECH_TTS_ONDEVICE_XIAOYA_ID, true))
    assert.throws(() => setModuleEnabled(IMAGE_ONDEVICE_FAST_ID, true))
    assert.throws(() => setModuleEnabled(OCR_ONDEVICE_ZH_ID, true))
  })

  it('installs an image pack without enabling and can turn it off', () => {
    noteModuleInstalled(IMAGE_ONDEVICE_FAST_ID)
    const mod = getCapabilityModule(IMAGE_ONDEVICE_FAST_ID)!
    assert.equal(isCapabilityModuleInstalled(mod), true)
    assert.equal(isCapabilityModuleEnabled(mod), false)
    assert.equal(loadOnDeviceImagePrefs().activePackId, '')
    setModuleEnabled(IMAGE_ONDEVICE_FAST_ID, true)
    assert.equal(isCapabilityModuleEnabled(mod), true)
    assert.equal(loadOnDeviceImagePrefs().activePackId, IMAGE_ONDEVICE_FAST_ID)
    setModuleEnabled(IMAGE_ONDEVICE_FAST_ID, false)
    assert.equal(isCapabilityModuleEnabled(mod), false)
    assert.equal(loadOnDeviceImagePrefs().installedPackIds.includes(IMAGE_ONDEVICE_FAST_ID), true)
    uninstallModule(IMAGE_ONDEVICE_FAST_ID)
    assert.equal(isCapabilityModuleInstalled(getCapabilityModule(IMAGE_ONDEVICE_FAST_ID)!), false)
    assert.equal(loadOnDeviceImagePrefs().activePackId, '')
  })

  it('installs an ocr pack without enabling and can turn it off', () => {
    noteModuleInstalled(OCR_ONDEVICE_ZH_ID)
    const mod = getCapabilityModule(OCR_ONDEVICE_ZH_ID)!
    assert.equal(isCapabilityModuleInstalled(mod), true)
    assert.equal(isCapabilityModuleEnabled(mod), false)
    assert.equal(loadOnDeviceOcrPrefs().activePackId, '')
    setModuleEnabled(OCR_ONDEVICE_ZH_ID, true)
    assert.equal(isCapabilityModuleEnabled(mod), true)
    assert.equal(loadOnDeviceOcrPrefs().activePackId, OCR_ONDEVICE_ZH_ID)
    setModuleEnabled(OCR_ONDEVICE_ZH_ID, false)
    assert.equal(isCapabilityModuleEnabled(mod), false)
    assert.equal(loadOnDeviceOcrPrefs().installedPackIds.includes(OCR_ONDEVICE_ZH_ID), true)
    uninstallModule(OCR_ONDEVICE_ZH_ID)
    assert.equal(isCapabilityModuleInstalled(getCapabilityModule(OCR_ONDEVICE_ZH_ID)!), false)
    assert.equal(loadOnDeviceOcrPrefs().activePackId, '')
  })

  it('rejects registering the image engine as a module', () => {
    assert.throws(() =>
      registerCapabilityModule({
        id: IMAGE_ENGINE_PACK_ID,
        slot: 'image',
        titleKey: 'settings.ondeviceImage.engine',
        install: 'pack',
        source: 'runtime',
      }),
    )
  })

  it('restores the previous network transport when disabling on-device LLM', () => {
    installChannelSlot({
      capabilities: { 'ai.byok': 'on', 'ondevice.llm': 'on' },
    })
    saveSettings({
      ...loadSettings(),
      aiTransport: 'byok',
    })
    markOnDeviceModelInstalled(ONDEVICE_MODEL_QWEN35_08B_ID, { select: false })
    setModuleEnabled(ONDEVICE_MODEL_QWEN35_08B_ID, true)
    assert.equal(loadSettings().aiTransport, 'ondevice')
    assert.equal(loadOnDeviceLlmPrefs().activeModelId, ONDEVICE_MODEL_QWEN35_08B_ID)
    setModuleEnabled(ONDEVICE_MODEL_QWEN35_08B_ID, false)
    assert.equal(loadSettings().aiTransport, 'byok')
    installChannelSlot(null)
  })

  it('moduleNeedsSignIn reads needsSignIn on the module, not hardcoded ids', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const registry = readFileSync(join(here, 'registry.ts'), 'utf8')
    assert.doesNotMatch(registry, /SPEECH_ASR_CLOUD_ID|SPEECH_TTS_CLOUD_ID/)
    assert.match(registry, /moduleDeclaresNeedsSignIn/)
  })

  it('asks for sign-in on cloud speech and online chat', () => {
    assert.equal(moduleNeedsSignIn(getCapabilityModule(SPEECH_ASR_CLOUD_ID)!), true)
    assert.equal(moduleNeedsSignIn(getCapabilityModule(SPEECH_TTS_CLOUD_ID)!), true)
    assert.equal(moduleNeedsSignIn(getCapabilityModule(LLM_ONLINE_MODULE_ID)!), true)
    assert.equal(moduleNeedsSignIn(getCapabilityModule(SPEECH_ASR_ONDEVICE_ZH_ID)!), false)
  })

  it('turns official chat off without using a login boolean', () => {
    saveSettings({
      ...loadSettings(),
      aiTransport: 'pocket_proxy',
    })
    setModuleEnabled(LLM_ONLINE_MODULE_ID, false)
    assert.equal(loadSettings().aiTransport, 'off')
    setModuleEnabled(LLM_ONLINE_MODULE_ID, true)
    assert.equal(loadSettings().aiTransport, 'pocket_proxy')
  })

  it('does not hardcode cloud ASR/TTS or system TTS in official modules; speech plugins register them', () => {
    resetCapabilityModulesForTests()
    resetHostPluginRuntimeForTests()
    installChannelSlot(null)
    assert.equal(getCapabilityModule(SPEECH_ASR_CLOUD_ID), undefined)
    assert.equal(getCapabilityModule(SPEECH_TTS_CLOUD_ID), undefined)
    assert.equal(getCapabilityModule(SPEECH_TTS_SYSTEM_ID), undefined)
    assert.equal(getCapabilityModule(SPEECH_ASR_ONDEVICE_ZH_ID), undefined)
    assert.equal(getCapabilityModule(LLM_ONLINE_MODULE_ID), undefined)
    installSpeechPluginModules()
    installOnDeviceSpeechAndLlmCapabilityModules()
    registerLlmOnlineCapabilityModuleForTests()
    assert.ok(getCapabilityModule(SPEECH_ASR_CLOUD_ID))
    assert.ok(getCapabilityModule(SPEECH_TTS_CLOUD_ID))
    assert.ok(getCapabilityModule(SPEECH_TTS_SYSTEM_ID))
    assert.ok(getCapabilityModule(SPEECH_ASR_ONDEVICE_ZH_ID))
    assert.ok(getCapabilityModule(LLM_ONLINE_MODULE_ID))
  })

  it('notifies open pages when runtime modules register or leave', (test) => {
    const events: boolean[] = []
    const unsubscribe = subscribeCapabilityModules(() => {
      events.push(Boolean(getCapabilityModule('runtime-asr-test')))
    })
    test.after(unsubscribe)
    registerCapabilityModule({
      id: 'runtime-asr-test',
      slot: 'asr',
      titleKey: 'settings.speech.cloudAsrTitle',
      install: 'none',
      source: 'runtime',
    })
    assert.ok(listCapabilityModules().some((m) => m.id === 'runtime-asr-test'))
    unregisterCapabilityModule('runtime-asr-test')
    assert.deepEqual(events, [true, false])
    unsubscribe()
    registerCapabilityModule({
      id: 'runtime-after-close', slot: 'asr', titleKey: 'test', install: 'none', source: 'runtime',
    })
    assert.equal(events.length, 2)
    assert.equal(
      listCapabilityModules().some((m) => m.id === 'runtime-asr-test'),
      false,
    )
  })

  it('shows image and video rows only when that create capability is on', () => {
    const listed = listCapabilityModules().map((m) => m.id)
    assert.equal(listed.includes(IMAGE_ONDEVICE_FAST_ID), false)
    assert.equal(listed.includes(VIDEO_EDIT_MODULE_ID), false)
    const here = dirname(fileURLToPath(import.meta.url))
    const official = readFileSync(join(here, 'official.ts'), 'utf8')
    assert.doesNotMatch(official, /create\.image|create\.video|image-ondevice-fast|video-edit-ondevice/)
    const imageSrc = readFileSync(
      join(here, '../../../../plugins/create-image/web/capability-modules.ts'),
      'utf8',
    )
    const videoSrc = readFileSync(
      join(here, '../../../../plugins/create-video/web/capability-modules.ts'),
      'utf8',
    )
    assert.match(imageSrc, /capability: 'create\.image'/)
    assert.match(imageSrc, /whenOnDeviceSettings: true/)
    assert.match(videoSrc, /capability: 'create\.video'/)
    assert.doesNotMatch(`${imageSrc}\n${videoSrc}`, /^\s*import /m)
    const image = {
      id: IMAGE_ONDEVICE_FAST_ID,
      slot: 'image' as const,
      titleKey: 'settings.page.ai.ondeviceImage',
      install: 'pack' as const,
      capability: 'create.image',
      whenOnDeviceSettings: true,
    }
    const video = {
      id: VIDEO_EDIT_MODULE_ID,
      slot: 'video' as const,
      titleKey: 'settings.page.ai.ondeviceVideo',
      install: 'none' as const,
      capability: 'create.video',
    }
    installChannelSlot({
      capabilities: {
        'create.image': 'on',
        'create.video': 'on',
        'ondevice.llm': 'on',
      },
    })
    assert.equal(pluginCapabilityModuleVisible(image), true)
    assert.equal(pluginCapabilityModuleVisible(video), true)
    installChannelSlot({ capabilities: {} })
    assert.equal(pluginCapabilityModuleVisible(image), false)
    assert.equal(pluginCapabilityModuleVisible(video), false)
    installChannelSlot(null)
  })

  it('lists on-device model rows from family plugins', () => {
    const ids = listCapabilityModules({ includeHidden: true }).map((m) => m.id)
    assert.ok(ids.includes(ONDEVICE_MODEL_QWEN35_08B_ID))
    assert.equal(ids.includes('needle2'), false)
    const here = dirname(fileURLToPath(import.meta.url))
    const official = readFileSync(join(here, 'official.ts'), 'utf8')
    assert.doesNotMatch(official, /qwen35-|smollm-135m|minicpm5-2b/)
    const qwen = readFileSync(
      join(here, '../../../../plugins/ondevice-model-qwen35/models.json'),
      'utf8',
    )
    assert.match(qwen, /qwen35-08b/)
    const row = {
      id: ONDEVICE_MODEL_QWEN35_08B_ID,
      slot: 'llm' as const,
      titleKey: 'settings.ondevice.model.qwen35_08b',
      install: 'pack' as const,
      capability: 'ondevice.llm',
      whenOnDeviceSettings: true,
    }
    installChannelSlot({
      capabilities: { 'ondevice.llm': 'on' },
    })
    assert.equal(pluginCapabilityModuleVisible(row), true)
    installChannelSlot({ capabilities: {} })
    assert.equal(pluginCapabilityModuleVisible(row), false)
    installChannelSlot(null)
  })

  it('lists OCR and detect rows from engine plugins', () => {
    const ids = listCapabilityModules({ includeHidden: true }).map((m) => m.id)
    assert.ok(ids.includes(OCR_ONDEVICE_ZH_ID))
    assert.ok(ids.includes('detect-ondevice-face'))
    assert.ok(ids.includes('detect-ondevice-object'))
    const here = dirname(fileURLToPath(import.meta.url))
    const official = readFileSync(join(here, 'official.ts'), 'utf8')
    assert.doesNotMatch(official, /ocr-ondevice-zh|detect-ondevice-face|detect-ondevice-object/)
    const ocr = readFileSync(
      join(here, '../../../../plugins/ondevice-engine-ort/ocr-packs.json'),
      'utf8',
    )
    assert.match(ocr, /ocr-ondevice-zh/)
    const row = {
      id: OCR_ONDEVICE_ZH_ID,
      slot: 'ocr' as const,
      titleKey: 'settings.page.ai.ondeviceOcr',
      install: 'pack' as const,
      capability: 'ondevice.ocr',
      whenOnDeviceSettings: true,
    }
    installChannelSlot({
      capabilities: { 'ondevice.ocr': 'on' },
    })
    assert.equal(pluginCapabilityModuleVisible(row), true)
    installChannelSlot({ capabilities: {} })
    assert.equal(pluginCapabilityModuleVisible(row), false)
    installChannelSlot(null)
  })
})
