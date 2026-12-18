import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Button } from './Button'
import { useUnsavedConnectionDraft } from './useUnsavedConnectionDraft.ts'
import {
  connectionDraftDirty,
  connectionMatchesStored,
} from '../lib/settings/connectionDraft.ts'
import { Field, TextInput } from './Field'
import { SettingsActionRow } from './SettingsActionRow'
import { SettingsGroup } from './SettingsGroup'
import { SettingsNavRow } from './SettingsNavRow'
import { SettingsSegmentedChoice } from './SettingsSegmentedChoice'
import { SettingsToggleRow } from './SettingsToggleRow'
import { ActionMenu } from './ActionMenu'
import { officialNetworkAllowed } from '../lib/cloud/officialNetwork.ts'
import { useT } from '../lib/i18n/react'
import {
  createByokProvider,
  DEFAULT_BYOK_PROVIDER_ID,
  defaultByokModelId,
  findModel,
  findProvider,
  isByokHttpProvider,
  POCKET_OFFICIAL_PROVIDER_ID,
} from '../lib/llm/aiProviders.ts'
import {
  byokPresetHostLabel,
  ensureByokPresetProvider,
  isCustomByokProvider,
  switchByokProviderProtocol,
  visibleByokPresets,
} from '../lib/llm/byokPresetCatalog.ts'
import { BYOK_PRESETS } from '../lib/llm/presets.generated.ts'
import { channelPluginBundled } from '../lib/capability/hostPluginBundle.ts'
import {
  byokCategoriesForModel,
  listedModelCategoryGroups,
  normalizeModelCategories,
} from '../lib/llm/modelCategories.ts'
import { DEFAULT_MODEL_RATES_CNY } from '../lib/llm/cost.ts'
import {
  readByokMonthPoints,
  subscribeByokMonthPoints,
} from '../lib/llm/byokPointsStore.ts'
import { formatPointCount } from '../lib/formatPointCount.ts'
import {
  ApiConfigError,
  ApiRequestError,
} from '../lib/chatClient'
import {
  formatAiProviderTestFail,
  formatAiProviderTestOk,
  settingsForProviderTest,
  testAiProvider,
} from '../lib/llm/providerTest.ts'
import { isGatewayPaired } from '../lib/gateway/client'
import { syncHostLlmToGatewayIfReady } from '../lib/gateway/syncLlm'
import { loadSettings, saveSettings } from '../lib/settings'
import { isByokUiEnabled, isByokUiUnlocked, setByokUiEnabled } from '../lib/cloud/byokUi.ts'
import { cloudGetMe, isCloudBuild } from '../lib/cloud/index.ts'
import { isOfficialAiProviderAvailable } from '../lib/cloud/serviceProfile.ts'
import { secretFilledStatus } from '../lib/maskSecret.ts'
import type {
  AiConfigSet,
  AiModelBillingMethod,
  AiModelConfig,
  AiModelRef,
  AiProviderConfig,
  ApiSettings,
  LlmCapabilityId,
  ModelCategoryId,
  ModelRateCny,
  ModelRateFieldsCny,
} from '../types'
import { getCachedOfficialCatalog } from '../lib/llm/officialCatalog.ts'
import {
  emptyBindings,
  ensureConfigSets,
  LOCAL_CAPABILITIES,
  projectEffortBindingsFromConfigSets,
  tiersForCapability,
} from '../lib/llm/configSets.ts'
import {
  aiHubGroupedPurposeRows,
} from '../lib/llm/aiHubPurposes.ts'
import { settingsPurposeRows } from '../lib/llm/aiSettingsModels.ts'
import { officialMobilePool } from '../lib/llm/slotPrefs.ts'
import type { SettingsPage } from '../lib/settingsNav'
import { SettingsMissingNotice } from './SettingsMissingNotice.tsx'
import {
  buildCustomProviderDraft,
  customProviderNeedsBaseUrl,
} from './aiHubCustomDraft.ts'
import { DialogueModelSettingsRow } from './ai-settings/DialogueModelSettingsRow.tsx'

const RATE_KEYS = [
  ['inputCacheHitPer1M', 'settings.ai.rate.cacheHit'],
  ['inputCacheMissPer1M', 'settings.ai.rate.cacheMiss'],
  ['outputPer1M', 'settings.ai.rate.output'],
] as const

function showsPeakRates(
  modelId: string,
  rates: ModelRateCny | undefined,
): boolean {
  return Boolean(rates?.peak || DEFAULT_MODEL_RATES_CNY[modelId]?.peak)
}

function RateFieldsEditor({
  modelId,
  rates,
  onChange,
}: {
  modelId: string
  rates: ModelRateCny | undefined
  onChange: (rates: ModelRateCny) => void
}) {
  const t = useT()
  const fallback = DEFAULT_MODEL_RATES_CNY[modelId]
  const current: ModelRateCny = {
    ...(rates ||
      fallback || {
        inputCacheHitPer1M: 0,
        inputCacheMissPer1M: 0,
        outputPer1M: 0,
      }),
  }
  if (!current.peak && fallback?.peak) current.peak = { ...fallback.peak }
  const showPeak = Boolean(current.peak)
  const peak: ModelRateFieldsCny = current.peak || {
    inputCacheHitPer1M: 0,
    inputCacheMissPer1M: 0,
    outputPer1M: 0,
  }
  return (
    <div className="settings-form-span-full">
      {showPeak ? (
        <p className="settings-section-preview">{t('settings.ai.rate.offPeak')}</p>
      ) : null}
      <div className="settings-rates-row">
        {RATE_KEYS.map(([key, labelKey]) => (
          <Field key={key} label={t(labelKey)}>
            <TextInput
              value={String(current[key] ?? '')}
              onChange={(e) => {
                const n = Number(e.target.value)
                if (!Number.isFinite(n) || n < 0) return
                onChange({
                  ...current,
                  [key]: n,
                  ...(current.peak ? { peak: current.peak } : {}),
                })
              }}
            />
          </Field>
        ))}
      </div>
      {showPeak ? (
        <>
          <p className="settings-section-preview">{t('settings.ai.rate.peak')}</p>
          <div className="settings-rates-row">
            {RATE_KEYS.map(([key, labelKey]) => (
              <Field key={`peak-${key}`} label={t(labelKey)}>
                <TextInput
                  value={String(peak[key] ?? '')}
                  onChange={(e) => {
                    const n = Number(e.target.value)
                    if (!Number.isFinite(n) || n < 0) return
                    onChange({
                      ...current,
                      peak: { ...peak, [key]: n },
                    })
                  }}
                />
              </Field>
            ))}
          </div>
        </>
      ) : null}
    </div>
  )
}

export type AiHubSection = 'hub' | 'purpose' | 'provider' | 'provider-model'

export type AiHubNavigateOpts = {
  providerId?: string
  modelId?: string
  capabilityId?: LlmCapabilityId
}

interface Props {
  section: AiHubSection
  providerId?: string
  modelId?: string
  capabilityId?: LlmCapabilityId
  onNavigate: (page: SettingsPage, opts?: AiHubNavigateOpts) => void
  onSaved: (settings: ApiSettings) => void
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}

function scrubBindingsForProvider(
  sets: Record<string, AiConfigSet>,
  removedProviderId: string,
  fallback: AiModelRef,
): Record<string, AiConfigSet> {
  const next: Record<string, AiConfigSet> = {}
  for (const [id, set] of Object.entries(sets)) {
    const bindings = { ...emptyBindings(), ...(set.bindings || {}) }
    for (const cap of LOCAL_CAPABILITIES) {
      const tierMap = { ...(bindings[cap] || {}) } as Record<
        string,
        AiModelRef | null
      >
      for (const tier of tiersForCapability(cap)) {
        const ref = tierMap[tier]
        if (ref?.providerId === removedProviderId) {
          tierMap[tier] = { ...fallback }
        }
      }
      ;(bindings as Record<string, unknown>)[cap] = tierMap
    }
    next[id] = { ...set, bindings }
  }
  return next
}

export function AiHubPanel({
  section,
  providerId,
  modelId,
  capabilityId,
  onNavigate,
  onSaved,
  onMessage,
  onError,
}: Props) {
  const t = useT()
  const [settings, setSettings] = useState(() => loadSettings())
  const [byokEnabled, setByokEnabled] = useState(() => isByokUiEnabled())
  const byokMonthPoints = useSyncExternalStore(
    subscribeByokMonthPoints,
    readByokMonthPoints,
    readByokMonthPoints,
  )
  const [showKey, setShowKey] = useState(false)
  const [busy, setBusy] = useState(false)
  const [newModelId, setNewModelId] = useState('')
  const draftSource = findProvider(settings.providers, providerId || '')
  const [connDraft, setConnDraft] = useState(() => ({
    name: draftSource?.name || '',
    baseUrl: draftSource?.baseUrl || '',
    apiKey: draftSource?.apiKey || '',
  }))
  const saveConnRef = useRef<() => boolean>(() => false)
  const connEditable = draftSource ? isByokHttpProvider(draftSource) : false
  const connLeave = useUnsavedConnectionDraft({
    id: 'settings.byok.connection',
    enabled: connEditable && section === 'provider',
    dirty:
      connEditable &&
      section === 'provider' &&
      connectionDraftDirty(connDraft, {
        name: draftSource?.name || '',
        baseUrl: draftSource?.baseUrl || '',
        apiKey: draftSource?.apiKey || '',
      }),
    save: () => saveConnRef.current(),
  })

  useEffect(() => {
    if (!draftSource) return
    setConnDraft({
      name: draftSource.name,
      baseUrl: draftSource.baseUrl || '',
      apiKey: draftSource.apiKey || '',
    })
    // Reset only when the saved connection changes, not when sibling fields
    // (models, bindings) replace the provider object.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- saved connection fields
  }, [
    draftSource?.id,
    draftSource?.name,
    draftSource?.baseUrl,
    draftSource?.apiKey,
  ])

  useEffect(() => {
    const official = isOfficialAiProviderAvailable()
    if (!(official && officialNetworkAllowed())) return
    let cancelled = false
    void cloudGetMe()
      .then(() => {
        if (cancelled) return
        const next = loadSettings()
        setSettings(next)
        onSaved(next)
      })
      .catch((error) => {
        if (!cancelled) console.error('AI catalog refresh failed', error)
      })
    return () => {
      cancelled = true
    }
    // Refresh once on mount. Parent onSaved is an inline closure and must not
    // retrigger /v1/me after setSettings.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only catalog refresh
  }, [])

  const persist = (next: ApiSettings) => {
    const configSets = ensureConfigSets(next)
    const effortBindings = projectEffortBindingsFromConfigSets(configSets)
    const saved = { ...next, configSets, effortBindings }
    saveSettings(saved)
    setSettings(saved)
    onSaved(saved)
  }

  const updateProviders = (
    providers: AiProviderConfig[],
    configSets?: Record<string, AiConfigSet>,
  ) => {
    persist({
      ...settings,
      providers,
      configSets: configSets || ensureConfigSets(settings),
    })
  }

  if (section === 'hub' || section === 'purpose') {
    const rows = aiHubGroupedPurposeRows(settingsPurposeRows(settings))
      .flatMap((group) => group.rows)
    return (
      <SettingsGroup title={t('settings.ai.hub.defaults')}>
        {rows.map((row) => (
          <DialogueModelSettingsRow
            key={row.capability}
            row={row}
            settings={settings}
            onNavigate={onNavigate}
            onPersist={persist}
            initiallyOpen={section === 'purpose' && capabilityId === row.capability}
            onClose={section === 'purpose' ? () => onNavigate('ai') : undefined}
          />
        ))}
      </SettingsGroup>
    )
  }

  // provider / provider-model
  const provider = findProvider(settings.providers, providerId || '')
  if (!provider) {
    return (
      <SettingsMissingNotice message={t('settings.ai.provider.missing')} />
    )
  }

  if (isByokHttpProvider(provider) && !isByokUiUnlocked()) {
    return (
      <div className="settings-stack">
        <SettingsGroup
          title={t('settings.ai.byok.toggle')}
          footer={t('settings.ai.hub.byokLockedHint')}
        >
          <SettingsActionRow
            title={t('settings.nav.ai')}
            onClick={() => onNavigate('ai')}
          />
        </SettingsGroup>
      </div>
    )
  }

  const patchProvider = (patch: Partial<AiProviderConfig>) => {
    const next = settings.providers.map((p) =>
      p.id === provider.id ? { ...p, ...patch } : p,
    )
    updateProviders(next)
  }

  const patchModel = (mid: string, patch: Partial<AiModelConfig>) => {
    patchProvider({
      models: provider.models.map((x) =>
        x.id === mid ? { ...x, ...patch } : x,
      ),
    })
  }

  const officialAvailable = isOfficialAiProviderAvailable()
  const officialUnavailable =
    provider.kind === 'pocket_official' && !officialAvailable
  const byokUnlocked = isByokUiUnlocked({
    byokUiEnabled: byokEnabled,
    officialAiAvailable: officialAvailable,
  })
  const primaryByok =
    settings.providers.find((p) => p.id === DEFAULT_BYOK_PROVIDER_ID) ||
    settings.providers.find((p) => isByokHttpProvider(p))
  const extraByok = settings.providers.filter(
    (p) =>
      isByokHttpProvider(p) &&
      p.id !== DEFAULT_BYOK_PROVIDER_ID &&
      p.id !== primaryByok?.id,
  )
  const isPrimaryByokProvider =
    Boolean(primaryByok) && provider.id === primaryByok.id
  const byokEditable = isByokHttpProvider(provider)
  const configuredByok = [
    ...(primaryByok ? [primaryByok] : []),
    ...extraByok,
  ]
  const visiblePresets = visibleByokPresets(BYOK_PRESETS, channelPluginBundled)
  const connDirty =
    byokEditable &&
    connectionDraftDirty(connDraft, {
      name: provider.name,
      baseUrl: provider.baseUrl || '',
      apiKey: provider.apiKey || '',
    })

  const saveConnection = (): boolean => {
    const draft = {
      name: connDraft.name,
      baseUrl: connDraft.baseUrl,
      apiKey: connDraft.apiKey,
    }
    try {
      patchProvider(draft)
    } catch {
      onError?.(t('settings.ai.byok.saveFailed'))
      return false
    }
    const stored = findProvider(loadSettings().providers, provider.id)
    const storedFields = stored
      ? {
          name: stored.name,
          baseUrl: stored.baseUrl || '',
          apiKey: stored.apiKey || '',
        }
      : null
    if (!connectionMatchesStored(draft, storedFields)) {
      onError?.(t('settings.ai.byok.saveFailed'))
      return false
    }
    connLeave.markClean()
    return true
  }
  saveConnRef.current = saveConnection

  const runTest = (
    targetModelId?: string,
    connection?: { name: string; baseUrl: string; apiKey: string },
  ) => {
    void (async () => {
      setBusy(true)
      try {
        const snap = loadSettings()
        const unsaved = Boolean(
          connection &&
            (connection.name !== provider.name ||
              connection.baseUrl !== (provider.baseUrl || '') ||
              connection.apiKey !== (provider.apiKey || '')),
        )
        const providers = unsaved
          ? settings.providers.map((item) =>
              item.id === provider.id ? { ...item, ...connection } : item,
            )
          : settings.providers
        const reply = await testAiProvider(
          { ...snap, providers },
          provider.id,
          targetModelId,
        )
        if (!unsaved && isGatewayPaired()) {
          const resolved = settingsForProviderTest(
            { ...snap, providers },
            provider.id,
            targetModelId,
          )
          const sync = await syncHostLlmToGatewayIfReady(resolved)
          if (sync.status === 'error') {
            onError?.(sync.message)
          }
        }
        onMessage?.(
          formatAiProviderTestOk(targetModelId || provider.models[0]?.id || '', reply),
        )
      } catch (err) {
        const raw =
          err instanceof ApiConfigError || err instanceof ApiRequestError
            ? err.message
            : err instanceof Error
              ? err.message
              : String(err)
        onError?.(
          formatAiProviderTestFail(
            targetModelId || provider.models[0]?.id || '',
            raw,
          ),
        )
      } finally {
        setBusy(false)
      }
    })()
  }

  if (section === 'provider-model') {
    const model = findModel(provider, modelId || '')
    if (!model) {
      return (
        <SettingsMissingNotice message={t('settings.ai.provider.modelMissing')} />
      )
    }
    const cats = normalizeModelCategories(model.categories)
    const showRateFooter =
      byokEditable &&
      Boolean(model.billingEnabled) &&
      model.billingMethod === 'cny_token' &&
      showsPeakRates(model.id, model.ratesCny)
    return (
      <div className="settings-stack">
        <SettingsGroup>
          <Field label={t('settings.ai.modelId')}>
            <p className="settings-field-value">{model.id}</p>
          </Field>
          <Field label={t('settings.ai.model.label')}>
            <TextInput
              value={model.label || ''}
              disabled={!byokEditable}
              onChange={(e) => patchModel(model.id, { label: e.target.value })}
            />
          </Field>
          {byokEditable ? (
            <Field label={t('settings.ai.model.baseUrl')}>
              <TextInput
                value={model.baseUrl || ''}
                onChange={(e) =>
                  patchModel(model.id, {
                    baseUrl: e.target.value.trim() || undefined,
                  })
                }
                autoComplete="off"
              />
            </Field>
          ) : null}
        </SettingsGroup>
        <SettingsGroup title={t('settings.ai.model.categories')}>
          <div className="settings-check-grid">
            {listedModelCategoryGroups().map((g) => (
              <label key={g.id} className="settings-check-row">
                <input
                  type="checkbox"
                  disabled={!byokEditable}
                  checked={cats.includes(g.id)}
                  onChange={(e) => {
                    const next = new Set(cats)
                    if (e.target.checked) next.add(g.id)
                    else next.delete(g.id)
                    const list = [...next] as ModelCategoryId[]
                    const categories: ModelCategoryId[] = list.length
                      ? list
                      : ['language']
                    const patch: {
                      categories: ModelCategoryId[]
                      supportsTools?: boolean
                    } = { categories }
                    if (g.id === 'tool_use') {
                      patch.supportsTools = e.target.checked
                        ? undefined
                        : false
                    }
                    patchModel(model.id, patch)
                  }}
                />
                <span>{t(g.labelKey)}</span>
              </label>
            ))}
          </div>
        </SettingsGroup>
        {byokEditable ? (
          <SettingsGroup
            title={t('settings.ai.billing.section')}
            footer={showRateFooter ? t('settings.ai.rate.peakHint') : undefined}
          >
            <SettingsToggleRow
              title={t('settings.ai.billing.enabled')}
              checked={model.billingEnabled}
              onChange={(on) => {
                patchModel(model.id, { billingEnabled: on })
              }}
            />
            <Field label={t('settings.ai.billing.method')}>
              <ActionMenu
                label={
                  model.billingMethod === 'cloud_quota'
                    ? t('settings.ai.billing.cloudQuota')
                    : t('settings.ai.billing.cnyToken')
                }
                items={(
                  ['cny_token', 'cloud_quota'] as AiModelBillingMethod[]
                ).map((method) => ({
                  id: method,
                  label:
                    method === 'cloud_quota'
                      ? t('settings.ai.billing.cloudQuota')
                      : t('settings.ai.billing.cnyToken'),
                  onClick: () => {
                    patchModel(model.id, {
                      billingMethod: method,
                      ratesCny:
                        method === 'cny_token'
                          ? model.ratesCny || DEFAULT_MODEL_RATES_CNY[model.id]
                          : undefined,
                    })
                  },
                }))}
              />
            </Field>
            {model.billingEnabled && model.billingMethod === 'cny_token' ? (
              <RateFieldsEditor
                modelId={model.id}
                rates={model.ratesCny || DEFAULT_MODEL_RATES_CNY[model.id]}
                onChange={(rates) => patchModel(model.id, { ratesCny: rates })}
              />
            ) : null}
          </SettingsGroup>
        ) : null}
        <SettingsGroup>
          <SettingsActionRow
            title={t('settings.ai.testConnection')}
            disabled={busy || officialUnavailable}
            busy={busy}
            busyLabel={t('settings.ai.testing')}
            onClick={() => runTest(model.id)}
          />
        </SettingsGroup>
        {byokEditable && provider.models.length > 1 ? (
          <SettingsGroup>
            <SettingsActionRow
              title={t('settings.common.remove')}
              danger
              onClick={() => {
                patchProvider({
                  models: provider.models.filter((x) => x.id !== model.id),
                })
                onNavigate('ai-provider', { providerId: provider.id })
              }}
            />
          </SettingsGroup>
        ) : null}
      </div>
    )
  }

  // provider detail (connection + model list)
  return (
    <div className="settings-stack">
      {officialUnavailable ? (
        <SettingsMissingNotice message={t('settings.ai.provider.needOnline')} />
      ) : null}
      {!isCloudBuild() && provider.kind === 'pocket_official' ? (
        <SettingsMissingNotice message={t('settings.ai.byok.hintNoOfficial')} />
      ) : null}

      {isPrimaryByokProvider && officialAvailable && byokUnlocked ? (
        <SettingsGroup
          title={t('settings.ai.hub.ownKey')}
          footer={t('settings.ai.byok.hint')}
        >
          <SettingsToggleRow
            title={t('settings.ai.byok.toggle')}
            hint={
              byokEnabled
                ? t('settings.ai.byok.monthPoints', {
                    points: formatPointCount(byokMonthPoints),
                  })
                : undefined
            }
            checked={byokEnabled}
            onChange={(on) => {
              setByokUiEnabled(on)
              setByokEnabled(on)
              onMessage?.(
                on
                  ? t('settings.ai.byok.enabled')
                  : t('settings.ai.byok.disabled'),
              )
            }}
          />
        </SettingsGroup>
      ) : null}

      {byokEditable && configuredByok.length > 1 ? (
        <SettingsGroup title={t('settings.ai.hub.configuredProviders')}>
          {configuredByok.map((item) => (
            <SettingsNavRow
              key={item.id}
              title={item.name}
              preview={t('settings.ai.provider.modelCount', {
                count: item.models.length,
              })}
              active={item.id === provider.id}
              onClick={() => {
                if (item.id === provider.id) return
                onNavigate('ai-provider', { providerId: item.id })
              }}
            />
          ))}
        </SettingsGroup>
      ) : null}

      <SettingsGroup title={t('settings.ai.provider.connection')}>
          <Field label={t('settings.ai.provider.name')}>
            <TextInput
              value={byokEditable ? connDraft.name : provider.name}
              disabled={provider.kind === 'pocket_official'}
              onChange={(e) => {
                const name = e.target.value
                if (byokEditable) {
                  setConnDraft((draft) => ({ ...draft, name }))
                  return
                }
                patchProvider({ name })
              }}
            />
          </Field>
          {byokEditable &&
          isCustomByokProvider(provider.id, visiblePresets) &&
          (provider.kind === 'chat_completions' || provider.kind === 'messages') ? (
            <div className="settings-group-item settings-byok-protocol">
              <SettingsSegmentedChoice
                items={[
                  {
                    id: 'chat_completions',
                    label: t('settings.ai.provider.protocolChat'),
                  },
                  {
                    id: 'messages',
                    label: t('settings.ai.provider.protocolMessages'),
                  },
                ]}
                value={provider.kind}
                onChange={(id) => {
                  if (id !== 'chat_completions' && id !== 'messages') return
                  if (id === provider.kind) return
                  const next = switchByokProviderProtocol(provider, id)
                  patchProvider({ kind: next.kind, models: next.models })
                }}
              />
            </div>
          ) : null}
          {byokEditable ? (
            <>
                <Field label={t('settings.ai.serviceUrl')}>
                  {customProviderNeedsBaseUrl(provider) ? (
                    <p className="settings-section-preview">
                      {t('settings.ai.serviceUrl.required')}
                    </p>
                  ) : null}
                  <TextInput
                    value={connDraft.baseUrl}
                    onChange={(e) => {
                      const baseUrl = e.target.value
                      setConnDraft((draft) => ({ ...draft, baseUrl }))
                    }}
                    placeholder={t('settings.ai.serviceUrl.hint')}
                    autoComplete="off"
                  />
                </Field>
                <Field label={t('settings.ai.apiKey')}>
                  {(() => {
                    const keyStatus = secretFilledStatus(connDraft.apiKey)
                    return (
                      <>
                        <div className="settings-field-notes">
                          <p className="settings-section-preview">
                            {t('settings.ai.apiKey.hint')}
                          </p>
                          {keyStatus.filled ? (
                            <p className="settings-section-preview">
                              {t('settings.ai.apiKey.statusFilled', {
                                masked: keyStatus.masked,
                              })}
                            </p>
                          ) : null}
                        </div>
                        <div className="settings-secret-input">
                          <TextInput
                            type={showKey ? 'text' : 'password'}
                            value={connDraft.apiKey}
                            onChange={(e) => {
                              const apiKey = e.target.value
                              setConnDraft((draft) => ({ ...draft, apiKey }))
                            }}
                            placeholder={
                              keyStatus.filled
                                ? t('settings.ai.apiKey.placeholderFilled')
                                : t('settings.ai.apiKey.placeholderEmpty')
                            }
                            autoComplete="off"
                          />
                          <button
                            type="button"
                            className="settings-secret-toggle"
                            aria-pressed={showKey}
                            onClick={() => setShowKey((value) => !value)}
                          >
                            {showKey
                              ? t('settings.common.hide')
                              : t('settings.common.show')}
                          </button>
                        </div>
                      </>
                    )
                  })()}
                </Field>
            </>
          ) : null}
      </SettingsGroup>

      <SettingsGroup
        title={
          provider.kind === 'pocket_official'
            ? t('settings.ai.official.mobileModels')
            : t('settings.ai.provider.models')
        }
      >
        {(provider.kind === 'pocket_official'
          ? officialMobilePool(
              getCachedOfficialCatalog() ||
                (settings.officialCatalog as ReturnType<
                  typeof getCachedOfficialCatalog
                >),
            ).map((m) => ({
              id: m.modelId,
              label: m.label || m.modelId,
            }))
          : provider.models
        ).map((m) => (
          <SettingsNavRow
            key={m.id}
            title={m.label || m.id}
            preview={m.label && m.label !== m.id ? m.id : undefined}
            onClick={() =>
              onNavigate('ai-provider-model', {
                providerId: provider.id,
                modelId: m.id,
              })
            }
          />
        ))}
        {byokEditable ? (
          <>
            <Field label={t('settings.common.add')}>
              <TextInput
                value={newModelId}
                onChange={(e) => setNewModelId(e.target.value)}
                placeholder="model-id"
                autoComplete="off"
              />
            </Field>
            <SettingsActionRow
              title={t('settings.common.add')}
              onClick={() => {
                const id = newModelId.trim()
                if (!id || findModel(provider, id)) return
                patchProvider({
                  models: [
                    ...provider.models,
                    {
                      id,
                      label: id,
                      billingEnabled: true,
                      billingMethod: 'cny_token',
                      ratesCny: DEFAULT_MODEL_RATES_CNY[id],
                      categories: byokCategoriesForModel(id),
                    },
                  ],
                })
                setNewModelId('')
                onNavigate('ai-provider-model', {
                  providerId: provider.id,
                  modelId: id,
                })
              }}
            />
          </>
        ) : null}
      </SettingsGroup>

      {!isPrimaryByokProvider && byokUnlocked && primaryByok ? (
        <SettingsGroup>
          <SettingsNavRow
            title={t('settings.ai.channel.byokSetup')}
            preview={t('settings.ai.hub.ownKeyPreview')}
            onClick={() =>
              onNavigate('ai-provider', { providerId: primaryByok.id })
            }
          />
        </SettingsGroup>
      ) : null}

      {byokEditable && byokUnlocked && visiblePresets.length > 0 ? (
        <SettingsGroup title={t('settings.ai.hub.commonProviders')}>
          {visiblePresets.map((preset) => {
            const added = settings.providers.some((item) => item.id === preset.providerId)
            return (
              <SettingsNavRow
                key={preset.pluginId}
                className="settings-byok-preset-row"
                title={preset.name}
                preview={byokPresetHostLabel(preset.baseUrl)}
                detail={added ? t('settings.ai.hub.presetAdded') : undefined}
                onClick={() => {
                  const result = ensureByokPresetProvider(settings.providers, preset)
                  if (result.created) updateProviders(result.providers)
                  onNavigate('ai-provider', { providerId: result.providerId })
                }}
              />
            )
          })}
        </SettingsGroup>
      ) : null}

      {byokEditable && byokUnlocked ? (
        <SettingsGroup title={t('settings.ai.hub.customConnections')}>
          <SettingsNavRow
            className="settings-byok-preset-row"
            title={t('settings.ai.provider.custom')}
            onClick={() => {
              const id = `byok_${Date.now().toString(36)}`
              const added = buildCustomProviderDraft(
                id,
                t('settings.ai.provider.custom'),
              )
              updateProviders([...settings.providers, added])
              onNavigate('ai-provider', { providerId: id })
            }}
          />
        </SettingsGroup>
      ) : null}

      {byokEditable ? (
        <SettingsGroup>
          <div className="settings-actions settings-pair-actions">
            <Button
              variant="primary"
              disabled={!connDirty || busy}
              onClick={() => {
                saveConnection()
              }}
            >
              {t('settings.common.save')}
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              loading={busy}
              loadingLabel={t('settings.ai.testing')}
              onClick={() => runTest(undefined, connDraft)}
            >
              {t('settings.ai.testConnection')}
            </Button>
          </div>
        </SettingsGroup>
      ) : (
        <SettingsGroup>
          <SettingsActionRow
            title={t('settings.ai.testConnection')}
            disabled={busy || officialUnavailable}
            busy={busy}
            busyLabel={t('settings.ai.testing')}
            onClick={() => runTest()}
          />
        </SettingsGroup>
      )}
      {byokEditable &&
      provider.id !== DEFAULT_BYOK_PROVIDER_ID &&
      provider.id !== POCKET_OFFICIAL_PROVIDER_ID ? (
        <SettingsGroup>
          <SettingsActionRow
            title={t('settings.common.remove')}
            danger
            onClick={() => {
              // The service is being removed: its draft no longer needs saving.
              connLeave.markClean()
              const next = settings.providers.filter((p) => p.id !== provider.id)
              const byok =
                next.find((p) => isByokHttpProvider(p)) ||
                createByokProvider({})
              const providers = next.some((p) => isByokHttpProvider(p))
                ? next
                : [...next, byok]
              const fallback: AiModelRef = {
                providerId: byok.id,
                modelId: byok.models[0]?.id || defaultByokModelId(),
              }
              const configSets = scrubBindingsForProvider(
                ensureConfigSets(settings),
                provider.id,
                fallback,
              )
              updateProviders(providers, configSets)
              onNavigate('ai')
            }}
          />
        </SettingsGroup>
      ) : null}
    </div>
  )
}
