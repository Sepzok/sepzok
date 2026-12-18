import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { intlFullAndroidTopSlot } from '../lib/intlSetup/watch.ts'
import { appendStableIds } from '../lib/settings/appendStableIds.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')

function src(path: string): string {
  return readFileSync(join(root, path), 'utf8')
}

/**
 * A useState(false) display switch that hides its row until a later effect
 * flips it is the mis-tap pattern. Busy flags that do not return null nearby
 * are left alone.
 */
function lateFalseSwitch(source: string): string[] {
  const hits: string[] = []
  const re = /const \[(\w+), set[A-Z]\w*\] = useState\(false\)/g
  for (const match of source.matchAll(re)) {
    const name = match[1]!
    const window = source.slice(match.index ?? 0, (match.index ?? 0) + 900)
    const hides =
      new RegExp(`if \\(!${name}\\) return null`).test(window) ||
      new RegExp(`\\{!${name} \\? null\\}`).test(window) ||
      new RegExp(`\\{!${name} \\? \\(`).test(window)
    if (hides) hits.push(name)
  }
  return hits
}

describe('settings row stability', () => {
  it('keeps ids already on screen and only appends new ones', () => {
    assert.deepEqual(appendStableIds(['a', 'b'], ['b', 'c', 'a']), ['a', 'b', 'c'])
    assert.deepEqual(appendStableIds([], ['b', 'a']), ['b', 'a'])
    assert.deepEqual(appendStableIds(['a', 'b'], ['a']), ['a'])
    assert.deepEqual(appendStableIds(['a', 'b'], ['a', 'b']), ['a', 'b'])
  })

  it('reserves the intl full-install block before the distribution label exists', () => {
    assert.equal(
      intlFullAndroidTopSlot({
        androidShell: false,
        localeGate: 'full',
        injected: false,
      }),
      'absent',
    )
    assert.equal(
      intlFullAndroidTopSlot({
        androidShell: true,
        localeGate: 'hold',
        injected: true,
      }),
      'absent',
    )
    assert.equal(
      intlFullAndroidTopSlot({
        androidShell: true,
        localeGate: 'full',
        injected: false,
      }),
      'reserved',
    )
    assert.equal(
      intlFullAndroidTopSlot({
        androidShell: true,
        localeGate: 'full',
        injected: true,
      }),
      'ready',
    )
  })

  it('does not hide a settings row behind a useState(false) switch', () => {
    const files = [
      'src/components/StorageManagerPanel.tsx',
      'src/components/LocalDataSettingsPanel.tsx',
      'src/components/KeyboardSettingsSection.tsx',
      'src/components/AppUpdatePanel.tsx',
      'plugins/speech-capture/web/SpeechSettingsPanel.tsx',
      'src/components/GatewaySettingsPanel.tsx',
      'src/components/online-settings/PreferOfficialCloudRow.tsx',
      'src/components/HostPluginsSettingsPanel.tsx',
      'src/components/CapabilityModulesPanel.tsx',
      'src/views/SettingsView.tsx',
      'src/views/settings/kernelPages.tsx',
    ]
    for (const file of files) {
      assert.deepEqual(lateFalseSwitch(src(file)), [], file)
    }
  })

  it('keeps the memory group in place before the inventory returns', () => {
    const file = src('src/components/StorageManagerPanel.tsx')
    assert.match(file, /SettingsPendingRow/)
    assert.match(file, /settings-stable-footer/)
    assert.doesNotMatch(file, /\{inv\?\.ram \?/)
  })

  it('keeps the restore row while the app count is unknown', () => {
    const file = src('src/components/LocalDataSettingsPanel.tsx')
    assert.match(file, /useState<number \| null>\(null\)/)
    assert.match(file, /SettingsPendingRow/)
    assert.match(file, /settings-stable-footer/)
    assert.doesNotMatch(file, /useState\(0\)/)
    assert.doesNotMatch(file, /appCount === 0 \? \(\s*<SettingsGroup/)
  })

  it('reads the keyboard bridge in the first state and lists apps after the switches', () => {
    const file = src('src/components/KeyboardSettingsSection.tsx')
    assert.match(file, /useState\(readKeyboardSnapshot\)/)
    assert.match(file, /readSpeechImeStatus\(\)/)
    assert.match(file, /useState<PocketApp\[\] \| null>\(null\)/)
    assert.match(file, /SettingsPendingRow/)
    assert.doesNotMatch(
      file,
      /useState<SpeechImeSnapshot>\(unavailableSpeechImeSnapshot\)/,
    )
    assert.ok(
      file.indexOf("t('settings.keyboard.pad.title')") <
        file.lastIndexOf('<SettingsPendingRow'),
      'app-list placeholder sits after the keyboard switches',
    )
  })

  it('starts the update bridge from the sync check and reserves install permission', () => {
    const file = src('src/components/AppUpdatePanel.tsx')
    assert.match(file, /useState\(hasAppUpdateBridge\)/)
    assert.doesNotMatch(file, /bridgeOk, setBridgeOk\] = useState\(false\)/)
    assert.match(
      file,
      /local == null \? \(\s*<SettingsPendingRow \/>\s*\) : !local\.canRequestPackageInstalls \? \(/,
    )
  })

  it('reads the on-device speech engine before the first paint', () => {
    const file = src('plugins/speech-capture/web/SpeechSettingsPanel.tsx')
    assert.match(
      file,
      /const \[engineInstalled, setEngineInstalled\] = useState\(\s*\(\) => Boolean\(readOnDeviceSpeechEngineStatus\(\)\?\.installed\),?\s*\)/,
    )
    assert.doesNotMatch(
      file,
      /engineInstalled, setEngineInstalled\] = useState\(false\)/,
    )
  })

  it('appends a corrupt gateway notice after the hub nav rows', () => {
    const file = src('src/components/GatewaySettingsPanel.tsx')
    const nav = file.lastIndexOf('settings.gateway.nav.pair')
    const banner = file.indexOf('settings.gateway.corrupt.banner')
    assert.ok(nav >= 0 && banner > nav, 'corrupt notice follows the nav rows')
  })

  it('reserves the intl install block at a fixed height', () => {
    const file = src('src/components/online-settings/PreferOfficialCloudRow.tsx')
    assert.match(file, /intlFullAndroidTopSlot/)
    assert.match(file, /reserved=\{intlSlot === 'reserved'\}/)
    assert.ok(
      file.indexOf('<AiServices') < file.indexOf('<IntlDevSetupChoice'),
    )
    assert.doesNotMatch(file, /setInterval/)
    const choice = src('src/components/online-settings/IntlDevSetupChoice.tsx')
    assert.match(choice, /disabled=\{!interactive\}/)
    assert.doesNotMatch(choice, /if \(!interactive\) return null/)
  })

  it('keeps model rows and services stable when quota and labels arrive', () => {
    const page = src('src/views/settings/toolPages.tsx')
    assert.ok(page.indexOf('<AiHubPanel') < page.indexOf('<PreferOfficialCloudRow'))
    const services = src('src/components/online-settings/PreferOfficialCloudRow.tsx')
    assert.doesNotMatch(services, /<PreferOfficialCloudChoice|setPreferOfficialCloudEnabled/)
    assert.match(services, /value=\{quota\}/)
    assert.doesNotMatch(services, /gate.remaining &&|gate.remaining !== null &&/)
    const css = src('src/styles/settings/settings-hub-nav.css')
    assert.match(css, /\.ai-row-value > \*\s*\{[^}]*white-space: nowrap/)
    assert.match(css, /\.settings-nav-row\.ai-model-row\s*\{[^}]*min-height: 62px/)
    assert.match(css, /\.settings-nav-row\.ai-service-row\s*\{[^}]*min-height: 50px/)
  })

  it('appends late plugin and contribution rows', () => {
    const plugins = src('src/components/HostPluginsSettingsPanel.tsx')
    assert.match(plugins, /appendStableIds/)
    assert.doesNotMatch(plugins, /\[\.\.\.hostRows, \.\.\.appRows\]\.sort/)
    const modules = src('src/components/CapabilityModulesPanel.tsx')
    const synthesisHub = src('plugins/speech-synthesis/web/modulesHubSections.tsx')
    assert.match(synthesisHub, /channelBundledGenerationPurpose\('speech_synthesis'\)/)
    assert.doesNotMatch(modules, /channelBundledGenerationPurpose\('speech_synthesis'\)/)
    assert.doesNotMatch(modules, /settings\.speech\.preferPlayback/)
    assert.match(modules, /seenModuleIds/)
    assert.match(modules, /seenEngineIds/)
    assert.doesNotMatch(
      modules,
      /\{visibleGenerationPurpose\('speech_synthesis'\) \? \(/,
    )
    assert.ok(
      modules.indexOf('<SettingsDisclosure') < modules.lastIndexOf('extraEngines'),
      'engines that arrive after the first frame stay after the disclosure',
    )
    assert.ok(
      modules.indexOf('<SettingsDisclosure') < modules.lastIndexOf('lateModules'),
    )
    const hub = src('src/views/settings/pages/DeveloperHubSettingsPage.tsx')
    assert.match(hub, /developerHubNavIdsByGroup/)
    assert.match(hub, /contributedNavRows\(\s*\['developer-hub'\]/)
    assert.doesNotMatch(hub, /registryRows\([\s\S]*\['developer',/)
    const devices = src('src/views/settings/kernelPages.tsx')
    assert.match(devices, /SettingsPendingRow/)
    assert.match(devices, /isInitialHostReconcilePending/)
    const view = src('src/views/SettingsView.tsx')
    assert.match(view, /useState\(channelOffersDeviceSettingsSection\)/)
    assert.match(view, /appendStableIds/)
    assert.doesNotMatch(
      view,
      /listSettingsSections\(runtimeInput\)\.some\(\s*\(section\) => section\.group === 'devices'/,
    )
  })

  it('keeps version and backup captions from changing the row height', () => {
    const version = src('src/views/settings/pages/AppVersionSettingsPage.tsx')
    assert.match(version, /settings-stable-footer/)
    assert.match(version, /settings\.update\.adsOmitted/)
    assert.doesNotMatch(
      version,
      /footer=\{adsOmitted \? t\('settings\.update\.adsOmitted'\) : undefined\}/,
    )
    const backup = src('src/components/AppBackupPanel.tsx')
    assert.match(backup, /useState<[\s\S]*\| null>\(null\)/)
    assert.match(backup, /SettingsPendingRow/)
    const feedback = src('src/components/online-settings/HelpFeedbackPanel.tsx')
    assert.match(feedback, /appendStableIds/)
  })
})
