import { getCapabilityModule } from '../../lib/capability/modules/index.ts'
import { STUDIO_HARNESS_SETTINGS_PAGE } from '../../lib/settings/settingsPageIds.assembled.ts'
import { getOnDeviceEngineCatalogRow } from '../../lib/ondevice/engineCatalog.ts'
import { getOnDeviceModel } from '../../lib/llm/ondevice/catalog.ts'
import {
  SPEECH_ASR_CLOUD_ID,
  SPEECH_TTS_CLOUD_ID,
} from '../../lib/speech/ondevice/ids.ts'
import { getSpeechPack } from '../../lib/speech/speechBridge.generated.ts'
import type { SettingsPage } from '../../lib/settingsNav'
import { settingsRegistryRoute } from '../../lib/settingsRegistry.ts'
import {
  findSettingsPageBody,
  findSettingsSection,
} from '../../lib/capability/contributions.ts'
import type { HostRuntimeInput } from '../../lib/capability/context.ts'
import type { LlmCapabilityId } from '../../types'

/** Ids of the item a settings subpage currently shows; titles of item pages derive from them. */
export interface SettingsPageTitleContext {
  moduleId?: string
  speechItemId?: string
  onDeviceModelId?: string
  aiCapabilityId?: LlmCapabilityId
  sessionInspectorTitle?: string
  /** Shared per page hop; reading it again decrypts settings through the native store. */
  runtimeInput: HostRuntimeInput
}

export function settingsPageTitle(
  p: SettingsPage,
  t: (key: string) => string,
  ctx: SettingsPageTitleContext,
): string {
  const {
    moduleId,
    speechItemId,
    onDeviceModelId,
    aiCapabilityId,
    sessionInspectorTitle,
    runtimeInput,
  } = ctx
  const contributedPage = findSettingsPageBody(p, runtimeInput)
  if (contributedPage?.titleKey) {
    return t(contributedPage.titleKey)
  }
  switch (p) {
    case 'root':
      return t('settings.root.title')
    case 'account-cloud':
      return t('settings.hub.accountCloud')
    case 'backup':
      return t('settings.hub.backup')
    case 'personalization':
      return t('settings.hub.personalization')
    case 'ai-input':
      return t('settings.hub.aiInput')
    case 'device-connections':
      return t('settings.hub.deviceConnections')
    case 'data-privacy':
      return t('settings.hub.dataPrivacy')
    case 'privacy':
      return t('settings.hub.privacy')
    case 'help-feedback':
      return t('settings.hub.helpFeedback')
    case 'about':
      return t('settings.hub.about')
    case 'language':
      return t('chrome.language.title')
    case 'appearance':
      return t('settings.page.appearance')
    case 'transition-speed':
      return t('settings.page.transitionSpeed')
    case 'wallpaper':
      return t('settings.page.wallpaper')
    case 'icon-plate':
      return t('settings.page.iconPlate')
    case 'icon-look':
      return t('settings.page.iconLook')
    case 'create-prefs':
      return t('settings.page.createPrefs')
    case 'online':
      return t('settings.page.cloud')
    case 'online-privacy':
      return t('settings.page.online.privacy')
    case 'online-legal':
      return t('settings.page.online.legal')
    case 'online-account':
      return t('settings.page.online.account')
    case 'online-experience':
      return t('settings.page.online.experience')
    case 'online-uploads':
      return t('settings.page.online.uploads')
    case 'online-data':
      return t('settings.userFeedback.sentTitle')
    case 'online-journal':
      return t('settings.page.diagnostics.journal')
    case 'online-webhook':
      return t('settings.page.diagnostics.webhook')
    case 'online-app-backup':
      return t('settings.page.online.appBackup')
    case 'online-pair-inbox':
      return t('settings.page.online.pairInbox')
    case 'online-connection':
      return t('settings.page.online.connection')
    case 'legal-doc':
      return t('settings.page.online.legalDoc')
    case 'ai':
      return t('settings.nav.ai')
    case 'modules':
      return t('settings.page.modules')
    case 'modules-item': {
      const id = moduleId || speechItemId || onDeviceModelId
      if (id === SPEECH_ASR_CLOUD_ID) return t('settings.speech.cloudAsrTitle')
      if (id === SPEECH_TTS_CLOUD_ID) return t('settings.speech.cloudTtsTitle')
      if (id === 'llm-online') return t('settings.modules.llmOnline')
      const engine = id ? getOnDeviceEngineCatalogRow(id) : undefined
      if (engine) return t(engine.titleKey)
      if (id && getSpeechPack(id)) return t(`settings.speech.pack.${id}.title`)
      const model = id ? getOnDeviceModel(id) : undefined
      if (model) return t(model.titleKey)
      const mod = id ? getCapabilityModule(id) : undefined
      return mod ? t(mod.titleKey) : t('settings.page.modules')
    }
    case 'ai-ondevice':
      return t('settings.page.ai.ondevice')
    case 'ai-ondevice-model': {
      const model = onDeviceModelId ? getOnDeviceModel(onDeviceModelId) : undefined
      return model ? t(model.titleKey) : t('settings.page.ai.ondeviceModel')
    }
    case 'ondevice-memory':
      return t('settings.page.ondeviceMemory')
    case 'speech':
      return t('settings.page.speech')
    case 'speech-input':
      return t('settings.page.speech.input')
    case 'speech-output':
      return t('settings.page.speech.output')
    case 'speech-input-item':
    case 'speech-output-item':
      if (speechItemId === SPEECH_ASR_CLOUD_ID) return t('settings.speech.cloudAsrTitle')
      if (speechItemId === SPEECH_TTS_CLOUD_ID) return t('settings.speech.cloudTtsTitle')
      if (speechItemId && getSpeechPack(speechItemId)) {
        return t(`settings.speech.pack.${speechItemId}.title`)
      }
      return t('settings.page.speech.item')
    case 'speech-advanced':
      return t('settings.page.speech.advanced')
    case 'keyboard':
      return t('settings.page.keyboard')
    case 'ai-purpose':
      return aiCapabilityId
        ? t(`settings.ai.capability.${aiCapabilityId}`)
        : t('settings.ai.hub.pickSource')
    case 'ai-provider':
      return t('settings.page.ai.provider')
    case 'ai-provider-model':
      return t('settings.page.ai.providerModel')
    case 'ai-effort':
      return t('settings.page.ai.effort')
    case 'ai-effort-cap':
      return aiCapabilityId
        ? t(`settings.ai.capability.${aiCapabilityId}`)
        : t('settings.page.ai.effortCap')
    case 'appVersion':
      return t('settings.page.appVersion')
    case 'application-update':
      return t('settings.page.appUpdate')
    case 'application-update-source':
      return t('settings.page.appUpdate.source')
    case 'application-update-auto':
      return t('settings.page.appUpdate.auto')
    case 'connect':
      return t('settings.page.connect')
    case 'harness':
      return t('settings.page.harness')
    case 'harness-rules':
      return t('settings.page.harness.rules')
    case 'harness-sessions':
      return t('settings.page.harness.sessions')
    case STUDIO_HARNESS_SETTINGS_PAGE:
      return t('settings.page.studioHarness')
    case 'appAccess':
      return t('settings.page.appAccess')
    case 'developer-hub':
      return t('settings.page.developerHub')
    case 'host-plugins':
      return t('settings.page.hostPlugins')
    case 'developer':
      return t('settings.page.developer')
    case 'developer-sessions':
      return t('settings.page.developer.sessions')
    case 'developer-session':
      return sessionInspectorTitle || t('settings.page.developer.sessions')
    case 'studio-chrome':
      return t('settings.page.studioChrome')
    case 'home-appearance':
      return t('settings.page.homeAppearance')
    case 'archived':
      return t('settings.page.archived')
    case 'storage':
      return t('settings.page.storage')
    case 'local-data':
      return t('settings.page.localData')
    case 'network-audit':
      return t('settings.page.networkAudit')
    case 'credits':
      return t('settings.page.credits')
    case 'licenses':
      return t('settings.page.licenses')
    default: {
      if (p.startsWith('plugin:')) {
        const section = findSettingsSection(p, runtimeInput)
        return section ? t(section.titleKey) : t('settings.root.title')
      }
      const route = settingsRegistryRoute(p)
      if (route?.titleKey) return t(route.titleKey)
      return t('settings.title')
    }
  }
}
