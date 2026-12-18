import { readSettingsCss } from '../../../../scripts/lib/read-settings-css.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { settingsEn } from '../../i18n/locales/en/settings.ts'
import { settingsZh } from '../../i18n/locales/zh-CN/settings.ts'
import { readSettingsViewSources } from '../../../views/settings/settingsViewSources.test.ts'

const here = dirname(fileURLToPath(import.meta.url))
const components = join(here, '../../../components')

describe('CapabilityModulesPanel layout', () => {
  const panel = readFileSync(join(components, 'CapabilityModulesPanel.tsx'), 'utf8')
  const row = readFileSync(join(components, 'CapabilityModuleRow.tsx'), 'utf8')
  const settingsView = readSettingsViewSources()

  it('uses a settings-list row: install or delete plus exclusive use and a chevron', () => {
    assert.match(panel, /CapabilityModuleRow/)
    assert.match(row, /capability-module-row-trailing/)
    assert.match(row, /capability-module-install/)
    assert.match(row, /capability-module-choice/)
    assert.match(row, /is-danger/)
    assert.match(row, /settings-nav-chevron/)
    assert.match(row, /className="capability-module-open"/)
    assert.equal((row.match(/role="switch"/g) || []).length, 1)
    assert.match(row, /aria-checked=\{enabled\}/)
    assert.match(row, /onEnableChange\?\.\(!enabled\)/)
    assert.doesNotMatch(row, /role="radio"/)
    assert.doesNotMatch(row, /type="radio"/)
    assert.doesNotMatch(row, /settings-switch/)
    assert.match(
      row,
      /const canEnable = moduleEnableSwitchShown\(\{ showEnable, showInstall, installed, downloading \}\)/,
    )
    assert.match(row, /const showInstallAction = showInstall && !installed && !downloading/)
    assert.match(row, /const showCancelAction = showInstall && downloading/)
    assert.match(row, /const showUninstallAction = showInstall && installed && !downloading/)
    assert.doesNotMatch(row, /SettingsToggleRow/)
    assert.doesNotMatch(row, /onInstallChange/)
  })

  it('points the drill-down chevron right wherever it sits', () => {
    const styles = join(here, '../../../styles')
    const settingsCss = readSettingsCss()
    assert.match(
      settingsCss,
      /\.settings-section-chevron\.settings-nav-chevron::before \{[^}]*rotate\(-45deg\)/,
    )
    assert.doesNotMatch(
      settingsCss,
      /\.settings-nav-row \.settings-nav-chevron::before/,
      'right-pointing chevron must not depend on a parent row class',
    )
    const rowsCss = readFileSync(join(styles, 'settings-rows.css'), 'utf8')
    assert.match(rowsCss, /\.capability-module-open \{[^}]*align-items:\s*center/)
  })

  it('puts host listen/dictate above the catalog', () => {
    const speechHub = readFileSync(
      join(here, '../../../../plugins/speech-capture/web/modulesHubSections.tsx'),
      'utf8',
    )
    assert.match(speechHub, /settings\.speech\.preferInput/)
    assert.match(speechHub, /settings\.speech\.micLevel/)
    const synthesisHub = readFileSync(
      join(here, '../../../../plugins/speech-synthesis/web/modulesHubSections.tsx'),
      'utf8',
    )
    assert.match(synthesisHub, /settings\.speech\.preferPlayback/)
    assert.doesNotMatch(panel, /settings\.speech\.preferPlayback/)
    assert.match(panel, /listCapabilityModulePanelSections\(hostInput, 'hubTop'\)/)
    assert.match(panel, /listCapabilityModulePanelSections\(hostInput, 'advanced'\)/)
    assert.match(panel, /settings\.modules\.group\.engine/)
    assert.match(panel, /listOnDeviceEngineCatalog/)
    assert.match(panel, /moduleListDownloadStatus/)
    assert.match(panel, /formatModuleListDownloadLabel/)
    assert.match(panel, /settings\.modules\.status\.engineDownloading/)
    assert.match(panel, /settings\.modules\.status\.modelDownloading/)
    assert.match(panel, /showEnable=\{false\}/)
    assert.match(panel, /showEnable=\{showEnable\}/)
    assert.match(panel, /const showEnable =\s*mod\.slot !== 'detect' && mod\.slot !== 'video' && contributedPackById\(mod\.id\)\?\.enableToggle !== false/)
    assert.match(panel, /settings\.modules\.status\.installed/)
    assert.match(panel, /getHostSetupQueue\(\)\.subscribe/)
    assert.doesNotMatch(panel, /received: 0, total: 0/)
    assert.ok(
      panel.indexOf('listCapabilityModulePanelSections(hostInput, \'hubTop\')') <
        panel.indexOf('settings.modules.group.engine'),
      'host speak/listen must sit above the engine catalog',
    )
    assert.ok(
      panel.indexOf('listCapabilityModulePanelSections(hostInput, \'hubTop\')') <
        panel.indexOf('GROUP_ORDER.slice(0, 3)'),
      'host speak/listen must sit above the module catalog',
    )
    assert.ok(
      panel.indexOf('GROUP_ORDER.slice(0, 3)') <
        panel.indexOf('<SettingsDisclosure'),
      'everyday speech and chat stay above advanced',
    )
    assert.ok(
      panel.indexOf('<SettingsDisclosure') <
        panel.indexOf('settings.modules.group.engine'),
      'engines stay in the advanced section',
    )
    assert.doesNotMatch(
      panel,
      /SpeechSettingsTestSection/,
      'speech module tests render in plugin module panels, not the hub list',
    )
  })

  it('uninstalls from the catalog with a confirm', () => {
    assert.match(panel, /uninstallModule\(removeId\)/)
    assert.match(panel, /afterRemove\?\.\(\)/)
    assert.match(panel, /cancelOnDevicePackDownload/)
    assert.match(panel, /cancelJobs\(related\)/)
    assert.doesNotMatch(panel, /cancelRemaining\(\)/)
    assert.match(panel, /settings\.modules\.removeTitle/)
    assert.match(panel, /settings\.speech\.cancelDownload/)
  })

  it('renders the modules hub behind plugin root nav, not kernel root entries', () => {
    assert.match(settingsView, /<CapabilityModulesPanel/)
    assert.match(settingsView, /new Set<SettingsPage>\(\['modules'\]\)/)
    assert.doesNotMatch(settingsView, /<OnDeviceLlmPanel/)
    assert.doesNotMatch(settingsView, /<OnDeviceImagePanel/)
    assert.doesNotMatch(settingsView, /<OnDeviceOcrPanel/)
  })

  it('lists image with speech and chat as catalog groups', () => {
    assert.match(
      panel,
      /const GROUP_ORDER: CapabilityModuleSlot\[\] = \['asr', 'tts', 'llm', 'image', 'ocr', 'detect', 'decision', 'video'\]/,
    )
    assert.match(panel, /GROUP_ORDER\.slice\(0, 3\)/)
    assert.match(panel, /GROUP_ORDER\.slice\(3\)/)
    assert.match(panel, /<SettingsDisclosure/)
    assert.match(panel, /if \(section === 'item'\) \{\s*return renderModuleSettings\(/)
    assert.doesNotMatch(panel, /engineRow\?\.id ===/)
    assert.doesNotMatch(panel, /mod\.id === LLM_ONLINE_MODULE_ID/)
    const modulePages = readFileSync(join(components, 'moduleSettingsPages.tsx'), 'utf8')
    assert.doesNotMatch(
      modulePages,
      /_ENGINE_PACK_ID|Record<string, \(ctx: SettingsContext\)|Record<string, \(mod: CapabilityModule/,
    )
    const pluginsRoot = join(here, '../../../../plugins')
    const engineRegistrars: Array<[string, string, string]> = [
      [
        join(pluginsRoot, 'ondevice-engine-llamacpp/web/registerLlmOnDevice.ts'),
        'registerLlmOnDeviceLlamacpp',
        'llm',
      ],
      [
        join(pluginsRoot, 'ondevice-engine-sdcpp/web/registerImageOnDevice.ts'),
        'registerImageOnDevicePlugins',
        'image',
      ],
      [
        join(pluginsRoot, 'ondevice-engine-ort/web/registerOcrOnDevice.ts'),
        'registerOcrOnDevicePlugins',
        'ocr',
      ],
      [
        join(pluginsRoot, 'ondevice-engine-sherpa/web/registerSpeechOnDevice.ts'),
        'registerSpeechOnDevicePlugins',
        'speech',
      ],
    ]
    for (const [file, fn, modality] of engineRegistrars) {
      const src = readFileSync(file, 'utf8')
      assert.match(src, new RegExp(`export function ${fn}\\(`))
      assert.match(src, /point: 'ondevice\.engine'/)
      assert.match(src, new RegExp(`modality: '${modality}'`))
    }
    assert.doesNotMatch(modulePages, /SLOT_MODULE_PAGES/)
    assert.match(modulePages, /mod\.settingsPanel/)
    const hub = readFileSync(join(components, 'AiHubPanel.tsx'), 'utf8')
    assert.doesNotMatch(hub, /onNavigate\('ai-ondevice-image'\)/)
  })

  it('does not render empty shells when no plugin content can show', () => {
    assert.match(panel, /const hubTopHasContent =/)
    assert.match(panel, /const advancedHasContent =/)
    assert.match(panel, /\{hubTopHasContent \? \(/)
    assert.match(panel, /\{advancedHasContent \? \(/)
    assert.match(panel, /const enginesVisible = onDeviceEnginesOn\(\) && !playerBootOn\(\)/)
    const visibility = readFileSync(
      join(here, '../../../lib/settings/pluginNavVisibility.ts'),
      'utf8',
    )
    assert.match(visibility, /onDeviceEnginesOn\(\) &&\s*!playerBootOn\(\)/)
    assert.match(visibility, /listRegisteredOnDeviceEngines\(\)\.length > 0/)
  })

  it('does not treat sign-in as in-use', () => {
    assert.match(panel, /enabled && moduleNeedsSignIn\(mod\)/)
    assert.doesNotMatch(
      panel,
      /if \(moduleNeedsSignIn\(mod\)\) return t\('settings\.modules\.status\.needSignIn'\)/,
    )
  })

  it('shows downloaded packs that are not the current pick', () => {
    assert.match(
      panel,
      /if \(mod\.install === 'pack' && isCapabilityModuleInstalled\(mod\)\) \{\s*return t\('settings\.modules\.status\.installed'\)/,
    )
    const rowsCss = readFileSync(join(here, '../../../styles/settings-rows.css'), 'utf8')
    const settingsCss = readSettingsCss()
    assert.match(rowsCss, /\.capability-module-choice \{/)
    assert.doesNotMatch(rowsCss, /\.capability-module-switch/)
    assert.doesNotMatch(settingsCss, /\.capability-module-switch/)
    assert.equal(settingsZh['settings.modules.enable'], '启用')
    assert.equal(settingsEn['settings.modules.enable'], 'Enable')
    assert.equal(settingsZh['settings.modules.status.installed'], '已安装 · 未启用')
    assert.equal(settingsEn['settings.modules.status.installed'], 'Installed · not enabled')
    assert.equal(
      settingsZh['settings.ondeviceImage.needEnabled'],
      '请到设置 → 语音与模型中启用图片生成。',
    )
    assert.equal(
      settingsZh['settings.ondeviceOcr.needEnabled'],
      '请到设置 → 语音与模型中启用文字识别。',
    )
  })
})
