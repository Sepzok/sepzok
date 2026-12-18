import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react'
import {
  loadThinkingEnabled,
  thinkingToEffortPreference,
  type AgentEffortPreference,
  type AgentEffortTier,
} from '../../../lib/agent/effortTier'
import { loadAllowHeavyProjects } from '../../../lib/studio/heavyProjects'
import { subscribeStudioDevPrefs } from '../../../lib/studio/devPrefs.ts'
import {
  getStudioSurfaceAllow,
  subscribeStudioSurfaceAllow,
  type StudioSurfaceAllow,
} from '../../../lib/studio/surfaceAllowance.ts'
import { loadSettings, saveSettings } from '../../../lib/settings'
import { cloudPutLlmPreferences } from '../../../lib/cloud/index.ts'
import { isByokUiUnlocked } from '../../../lib/cloud/byokUi.ts'
import { isOfficialAiProviderAvailable } from '../../../lib/cloud/serviceProfile.ts'
import {
  onDeviceEnginesOn,
  playerBootOn,
} from '../../../lib/capability/query.ts'
import { shouldOfferPackLightAppApk } from '../../../lib/player/eligibility.ts'
import { POCKET_OFFICIAL_PROVIDER_ID } from '../../../lib/llm/aiProviders.ts'
import { withResolvedModel } from '../../../lib/llm/resolveEffortModel.ts'
import { getCachedOfficialCatalog } from '../../../lib/llm/officialCatalog.ts'
import {
  applyLocalDialogueBinding,
  officialCustomizeDialogueBody,
  studioWriteTier,
} from '../../../lib/llm/slotPrefs.ts'
import { buildStudioComposerModelGroups } from '../../../lib/llm/studioModelGroups.ts'
import { listRegisteredAiSources } from '../../../lib/capability/contributions.ts'
import type {
  StudioPlusProvider,
  StudioPlusSecondaryItem,
} from '../../../components/StudioComposerPlusPanel'
import { ONDEVICE_MODELS } from '../../../lib/llm/ondevice/catalog.ts'
import {
  isOfficialAppFlowPin,
  shouldClearAppFlowPinOnWriterChange,
} from '../../../lib/agent/harnessPacks/index.ts'
import { loadOnDeviceLlmPrefs } from '../../../lib/llm/ondevice/prefs.ts'
import { patchAppStudioHarness } from '../../../lib/studioPersist'
import { requestSettingsNavigateConfirm } from '../../../lib/firstRun/settingsNavigateConfirm.ts'
import type { useT } from '../../../lib/i18n/react'
import type { StudioWorkbenchFeatures } from '../pieces/features.ts'
import type { ApiSettings, PocketApp } from '../../../types'
import type { SettingsPage } from '../../../lib/settingsNav'

type Tr = ReturnType<typeof useT>

export function useStudioModelState() {
  const [effortPreference, setEffortPreference] = useState<AgentEffortPreference>(
    () => thinkingToEffortPreference(loadThinkingEnabled()),
  )
  const effortPreferenceRef = useRef(effortPreference)
  effortPreferenceRef.current = effortPreference
  const [allowHeavyProjects, setAllowHeavyProjects] = useState(() =>
    loadAllowHeavyProjects(),
  )
  const [surfaceAllow, setSurfaceAllow] = useState<StudioSurfaceAllow>(() =>
    getStudioSurfaceAllow(),
  )
  useEffect(
    () =>
      subscribeStudioSurfaceAllow(() => {
        setSurfaceAllow(getStudioSurfaceAllow())
      }),
    [],
  )
  return {
    effortPreference,
    setEffortPreference,
    effortPreferenceRef,
    allowHeavyProjects,
    setAllowHeavyProjects,
    surfaceAllow,
    setSurfaceAllow,
  }
}

export function useStudioModelDevPrefs({
  setEffortPreference,
  setActiveEffortTier,
  setActiveEstTurns,
  setAllowHeavyProjects,
}: {
  setEffortPreference: Dispatch<SetStateAction<AgentEffortPreference>>
  setActiveEffortTier: Dispatch<SetStateAction<AgentEffortTier | null>>
  setActiveEstTurns: Dispatch<SetStateAction<number | null>>
  setAllowHeavyProjects: Dispatch<SetStateAction<boolean>>
}) {
  // 创作实验开关只在设置 → 开发者选项里改；改完这里按存储重读。
  useEffect(
    () =>
      subscribeStudioDevPrefs(() => {
        const thinking = loadThinkingEnabled()
        setEffortPreference(thinkingToEffortPreference(thinking))
        setActiveEffortTier(thinking ? null : 'turbo')
        setActiveEstTurns(null)
        setAllowHeavyProjects(loadAllowHeavyProjects())
      }),
    [],
  )
}

export function useStudioModelPicker({
  app,
  settings,
  features,
  tr,
  busy,
  effortPreference,
  persist,
  setError,
  onGoSettings,
  packApkReady,
  setNewChatConfirmOpen,
  setPackTarget,
}: {
  app: PocketApp
  settings: ApiSettings
  features: StudioWorkbenchFeatures
  tr: Tr
  busy: boolean
  effortPreference: AgentEffortPreference
  persist: (next: PocketApp) => Promise<PocketApp>
  setError: (message: string, detail?: string) => void
  onGoSettings: (page?: SettingsPage) => void
  packApkReady: boolean
  setNewChatConfirmOpen: Dispatch<SetStateAction<boolean>>
  setPackTarget: Dispatch<SetStateAction<PocketApp | null>>
}) {
  const [studioModelTick, setStudioModelTick] = useState(0)
  const studioTextTier = studioWriteTier(effortPreference)
  const prevWriteTransportRef = useRef<string | undefined>(undefined)
  const onDeviceTitle = useCallback(
    (modelId: string) => {
      const entry = ONDEVICE_MODELS.find((m) => m.id === modelId)
      return entry ? tr(entry.titleKey) : modelId
    },
    [tr],
  )
  const plusProviders: StudioPlusProvider[] = useMemo(() => {
    const live = loadSettings()
    const writeTier = studioWriteTier(effortPreference)
    const catalog =
      getCachedOfficialCatalog() ||
      (live.officialCatalog as ReturnType<typeof getCachedOfficialCatalog>)

    const bindLocal = (providerId: string, modelId: string) => {
      saveSettings(
        applyLocalDialogueBinding(loadSettings(), { providerId, modelId }),
      )
      setStudioModelTick((n) => n + 1)
      if (
        (features.harnessSurface ?? 'app') === 'app' &&
        isOfficialAppFlowPin(app.studioHarnessId)
      ) {
        void persist(patchAppStudioHarness(app, undefined))
      }
    }

    const bindOfficial = (providerId: string, modelId: string) => {
      bindLocal(POCKET_OFFICIAL_PROVIDER_ID, modelId)
      void cloudPutLlmPreferences(
        officialCustomizeDialogueBody({ providerId, modelId }),
      )
        .then(() => setStudioModelTick((n) => n + 1))
        .catch((err) => {
          setError(
            tr('settings.ai.official.prefsFailed', {
              message: err instanceof Error ? err.message : String(err),
            }),
          )
        })
    }

    return buildStudioComposerModelGroups({
      settings: live,
      catalog,
      writeTier,
      installedModelIds: loadOnDeviceLlmPrefs().installedModelIds,
      onDeviceOnly: features.onDeviceOnlyModels,
      includeOfficial: isOfficialAiProviderAvailable(),
      includeByok: isByokUiUnlocked(),
      includeOnDevice:
        features.onDeviceOnlyModels ||
        (onDeviceEnginesOn() && !playerBootOn()),
      onDeviceTitle,
      sources: listRegisteredAiSources(),
    }).map((group) => ({
      id: group.id,
      label: tr(`studio.composer.provider.${group.id}`),
      hint:
        group.id === 'official'
          ? tr('studio.composer.provider.officialHint')
          : undefined,
      models: group.models.map((model) => ({
        id: model.id,
        label: model.needsDownload
          ? tr('studio.composer.modelNeedDownload', { name: model.label })
          : model.label,
        selected: model.selected,
        disabled: busy,
        onSelect: () => {
          if (group.id === 'ondevice' && model.needsDownload) {
            void (async () => {
              const go = await requestSettingsNavigateConfirm(
                tr,
                'downloadOnDeviceModel',
              )
              if (!go) return
              onGoSettings('ai-ondevice')
            })()
            return
          }
          if (group.id === 'official') {
            bindOfficial(model.providerId, model.modelId)
            return
          }
          bindLocal(model.providerId, model.modelId)
        },
      })),
    }))
  }, [
    app,
    busy,
    effortPreference,
    features.harnessSurface,
    features.onDeviceOnlyModels,
    onDeviceTitle,
    onGoSettings,
    persist,
    setError,
    settings,
    studioModelTick,
    tr,
  ])

  const plusSecondaryItems: StudioPlusSecondaryItem[] = useMemo(() => {
    const items: StudioPlusSecondaryItem[] = [
      {
        id: 'new-chat',
        label: tr('studio.chat.new'),
        disabled: busy || app.messages.length === 0,
        onClick: () => setNewChatConfirmOpen(true),
      },
    ]
    if (shouldOfferPackLightAppApk(app) && packApkReady) {
      items.push({
        id: 'packApk',
        label: tr('studio.menu.packApk'),
        disabled: busy,
        onClick: () => setPackTarget(app),
      })
    }
    return items
  }, [app, busy, packApkReady, tr])
  useEffect(() => {
    const write = withResolvedModel(loadSettings(), studioTextTier)
    const next = write.aiTransport
    const prev = prevWriteTransportRef.current
    prevWriteTransportRef.current = next
    if (
      shouldClearAppFlowPinOnWriterChange({
        prevTransport: prev,
        nextTransport: next,
        pin: app.studioHarnessId,
      })
    ) {
      void persist(patchAppStudioHarness(app, undefined))
    }
  }, [app, persist, settings, studioModelTick, studioTextTier])
  return { plusProviders, plusSecondaryItems, studioTextTier, studioModelTick }
}
