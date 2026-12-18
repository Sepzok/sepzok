import type { ReactElement, ReactNode } from 'react'
import { StorageOverview } from '../../components/DataOverview'
import { HostCompatNotice } from '../../components/HostCompatNotice'
import { SettingsChoicePage } from '../../components/SettingsChoicePage'
import { SettingsGroup } from '../../components/SettingsGroup'
import { SettingsPendingRow } from '../../components/SettingsPendingRow'
import {
  findSettingsPageBody,
  listSettingsHubRows,
} from '../../lib/capability/contributions.ts'
import { HelpFeedbackPanel } from '../../components/online-settings/HelpFeedbackPanel.tsx'
import type { HostRuntimeInput } from '../../lib/capability/context.ts'
import { isInitialHostReconcilePending } from '../../lib/capability/hostBootstrap.ts'
import { readHostWallpaperPreset } from '../../lib/hostWallpaper'
import { WallpaperSettingsPage } from '../../components/WallpaperSettingsPage'
import { CreatePrefsSettingsPage } from '../../components/CreatePrefsSettingsPage'
import type { listAboutFilings } from '../../lib/capability/contributions.ts'
import {
  isHostAppearance,
  resolveHostColorScheme,
  saveHostAppearance,
  type HostAppearance,
} from '../../lib/hostAppearance'
import {
  isHostUiMotionSpeed,
  saveHostUiMotion,
  type HostUiMotionSpeed,
} from '../../lib/hostUiMotion'
import {
  isLauncherIconPlateMode,
  saveLauncherIconPlate,
  type LauncherIconPlateMode,
} from '../../lib/hostLauncherIconPlate'
import {
  isDefaultLauncherIconLook,
  type LauncherIconLook,
} from '../../lib/hostLauncherIconLook'
import { LauncherIconLookPage, PersonalizationPreview } from './pages/LauncherIconLookPage'
import type { SettingsPage } from '../../lib/settingsNav'
import { applyActiveThemeForScheme } from '../../lib/themes'
import type { Locale } from '../../lib/i18n/types'
import { isTestBuild } from '../../lib/distribution/buildKind.ts'

export const KERNEL_SETTINGS_PAGE_IDS = [
  'personalization',
  'device-connections',
  'privacy',
  'data-privacy',
  'help-feedback',
  'about',
  'language',
  'appearance',
  'transition-speed',
  'icon-plate',
  'icon-look',
  'wallpaper',
  'create-prefs',
] as const satisfies readonly SettingsPage[]

export type KernelSettingsPageId = (typeof KERNEL_SETTINGS_PAGE_IDS)[number]

function isKernelSettingsPage(
  page: SettingsPage,
): page is KernelSettingsPageId {
  return (KERNEL_SETTINGS_PAGE_IDS as readonly string[]).includes(page)
}

export interface KernelSettingsPageContext {
  registryRows: (
    parent: SettingsPage,
    ids?: readonly SettingsPage[],
    details?: Partial<Record<SettingsPage, string>>,
    showPreview?: boolean,
  ) => ReactElement[]
  /** Rows for plugin settings.section contributions in one group (already filtered by `when`). */
  contributedRows: (group: string) => ReactElement[]
  contributedNavRows: (parents: readonly SettingsPage[]) => ReactElement[]
  runtimeInput: HostRuntimeInput
  t: (key: string, params?: Record<string, unknown>) => string
  appearance: HostAppearance
  transitionSpeed: HostUiMotionSpeed
  wallpaperOn: boolean
  iconPlate: LauncherIconPlateMode
  iconLook: LauncherIconLook
  /** Filings for the about page, read once per page hop by the settings view. */
  aboutFilings: ReturnType<typeof listAboutFilings>
  shellVersionName: string
  locale: Locale
  setLocale: (next: Locale) => void
  goBack: () => boolean
  setMessage: (msg: string) => void
  setTransitionSpeed: (speed: HostUiMotionSpeed) => void
  showSettingsError: (msg: string) => void
  openSettingsPage: (page: SettingsPage) => void
  onOpenApp?: (appId: string) => void
}

export function renderKernelSettingsPage(
  page: SettingsPage,
  ctx: KernelSettingsPageContext,
): ReactNode | null {
  if (!isKernelSettingsPage(page)) return null

  const {
    registryRows,
    contributedRows,
    contributedNavRows,
    runtimeInput,
    t,
    appearance,
    transitionSpeed,
    wallpaperOn,
    iconPlate,
    iconLook,
    aboutFilings,
    shellVersionName,
    locale,
    setLocale,
    goBack,
    setMessage,
    setTransitionSpeed,
    showSettingsError,
    openSettingsPage,
    onOpenApp,
  } = ctx

  switch (page) {
    case 'personalization':
      return (
        <div className="settings-stack">
          <PersonalizationPreview look={iconLook} />
          <SettingsGroup>
            {registryRows('personalization', undefined, {
              appearance: t(`settings.appearance.${appearance}`),
              'transition-speed': t(`settings.transitionSpeed.${transitionSpeed}`),
              wallpaper: wallpaperOn
                ? t('settings.wallpaper.set')
                : t(readHostWallpaperPreset().labelKey),
              'icon-plate': t(`settings.iconPlate.${iconPlate}`),
              'icon-look': isDefaultLauncherIconLook(iconLook)
                ? t('settings.iconLook.default')
                : t('settings.iconLook.adjusted'),
            }, false)}
          </SettingsGroup>
        </div>
      )
    case 'device-connections': {
      const deviceRows = contributedRows('devices')
      return (
        <div className="settings-stack" data-testid="settings-device-connections">
          <SettingsGroup>
            {deviceRows.length
              ? deviceRows
              : isInitialHostReconcilePending()
                ? <SettingsPendingRow />
                : null}
          </SettingsGroup>
        </div>
      )
    }
    case 'privacy':
      return (
        <div className="settings-stack">
          <SettingsGroup>{registryRows('privacy')}</SettingsGroup>
        </div>
      )
    case 'data-privacy':
      return (
        <div className="settings-stack">
          <StorageOverview />
          <SettingsGroup>
            {registryRows('data-privacy')}
            {contributedNavRows(['data-privacy'])}
          </SettingsGroup>
        </div>
      )
    case 'help-feedback': {
      // The feedback panel lives on this hub directly (send + my feedback +
      // run log), instead of behind a "发送反馈" nav row that opens a page
      // repeating the same 发送反馈 row. The online-data route remains as a
      // deep-link alias rendering the same panel; only hub navigation skips
      // the duplicate layer. Rendered only when the cloud-api plugin
      // contributes that page, per the plugin mechanism.
      const feedbackBody = findSettingsPageBody('online-data', runtimeInput)
      return (
        <div className="settings-stack">
          <SettingsGroup>
            {listSettingsHubRows(runtimeInput, 'help-feedback').map((row) => (
              <row.Row key={row.id} />
            ))}
            {feedbackBody ? null : registryRows('help-feedback')}
          </SettingsGroup>
          {feedbackBody ? (
            <HelpFeedbackPanel
              onNavigate={openSettingsPage}
              onMessage={setMessage}
              onOpenApp={onOpenApp}
            />
          ) : null}
        </div>
      )
    }
    case 'about': {
      const filings = aboutFilings
      return (
        <div className="settings-about-page">
          <HostCompatNotice surface="about" />
          <SettingsGroup>
            {registryRows(
              'about',
              undefined,
              shellVersionName
                ? {
                    appVersion: isTestBuild()
                      ? `${shellVersionName} ${t('chrome.build.test')}`
                      : shellVersionName,
                  }
                : {},
            )}
          </SettingsGroup>
          {filings.map((filing) => (
            <a
              key={`${filing.pluginId}:${filing.id}`}
              className="settings-about-filing"
              data-testid="settings-about-filing"
              href={filing.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t(filing.labelKey)}
            >
              {filing.number}
            </a>
          ))}
        </div>
      )
    }
    case 'language':
      return (
        <SettingsChoicePage
          value={locale}
          items={[
            { id: 'zh-CN', label: t('chrome.language.zhCN') },
            { id: 'en', label: t('chrome.language.en') },
          ]}
          onChange={(id) => {
            setLocale(id === 'en' ? 'en' : 'zh-CN')
            goBack()
          }}
        />
      )
    case 'appearance':
      return (
        <SettingsChoicePage
          value={appearance}
          items={[
            { id: 'light', label: t('settings.appearance.light') },
            { id: 'dark', label: t('settings.appearance.dark') },
            { id: 'system', label: t('settings.appearance.system') },
          ]}
          onChange={(id) => {
            if (!isHostAppearance(id)) return
            saveHostAppearance(id)
            void applyActiveThemeForScheme(resolveHostColorScheme(id)).then(
              (warning) => {
                if (warning) setMessage(warning)
              },
            )
            goBack()
          }}
        />
      )
    case 'transition-speed':
      return (
        <SettingsChoicePage
          value={transitionSpeed}
          items={[
            { id: 'off', label: t('settings.transitionSpeed.off') },
            { id: 'fast', label: t('settings.transitionSpeed.fast') },
            { id: 'standard', label: t('settings.transitionSpeed.standard') },
            { id: 'slow', label: t('settings.transitionSpeed.slow') },
          ]}
          onChange={(id) => {
            if (!isHostUiMotionSpeed(id)) return
            saveHostUiMotion(id)
            setTransitionSpeed(id)
            goBack()
          }}
        />
      )
    case 'icon-plate':
      return (
        <SettingsChoicePage
          value={iconPlate}
          items={[
            { id: 'app', label: t('settings.iconPlate.app') },
            { id: 'transparent', label: t('settings.iconPlate.transparent') },
          ]}
          onChange={(id) => {
            if (!isLauncherIconPlateMode(id)) return
            saveLauncherIconPlate(id)
            goBack()
          }}
        />
      )
    case 'icon-look':
      return <LauncherIconLookPage />
    case 'wallpaper':
      return <WallpaperSettingsPage onError={showSettingsError} />
    case 'create-prefs':
      return <CreatePrefsSettingsPage />
    default: {
      const _exhaustive: never = page
      return _exhaustive
    }
  }
}