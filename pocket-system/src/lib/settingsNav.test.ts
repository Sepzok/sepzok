import { readSettingsCss } from '../../scripts/lib/read-settings-css.mjs'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { installChannelSlot } from './capability/query.ts'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  canonicalizeSettingsPage,
  isDeveloperSettingsPage,
  isSettingsPage,
  peelSettingsPage,
  settingsDepth,
  settingsHistoryMode,
  settingsPageForCapabilityRequests,
  settingsPageForBlockingReason,
  settingsParent,
  type SettingsPage,
} from './settingsNav.ts'
import { onlineConnectionSettingsVisible } from './cloud/shippingServiceUi.ts'
import {
  SETTINGS_ROUTES,
  searchableSettingsRoutes,
  settingsRegistryChildren,
} from './settingsRegistry.ts'
import {
  applyHostPlugin,
  resetHostPluginRuntimeForTests,
} from './capability/context.ts'
import type { HostContribution } from './capability/contributions.ts'
import { listSettingsSections } from './capability/contributions.ts'
import { collectHostRuntimeInput } from './capability/input.ts'
import { readSettingsViewSources } from '../views/settings/settingsViewSources.test.ts'
import { registerCatalogHostPlugin } from './capability/hostUnitRegistration.ts'
import { resolveActive } from './capability/hostPluginState.ts'
import type { HostPlugin } from './capability/hostPluginTypes.ts'

describe('plugin settings sections', () => {
  const Page = () => null
  const plugin: HostPlugin = {
    id: 'fake-devices',
    kind: 'capability',
    space: 'fake.devices',
    provides: ['fake.devices'],
    requires: [],
    layer: 'L0',
    titleKey: 'settings.mineDevices.title',
    summaryKey: 'settings.mineDevices.title',
    resolveState: resolveActive,
  }
  const contributions: HostContribution[] = [
    {
      point: 'settings.section',
      id: 'plugin:fake-late',
      pluginId: 'fake-devices',
      order: 30,
      settingsSection: { group: 'devices', titleKey: 'settings.mineDevices.title', Page },
    },
    {
      point: 'settings.section',
      id: 'plugin:fake-early',
      pluginId: 'fake-devices',
      order: 10,
      settingsSection: { group: 'devices', titleKey: 'settings.mineDevices.title', Page },
    },
    {
      point: 'settings.section',
      id: 'plugin:fake-general',
      pluginId: 'fake-devices',
      order: 5,
      settingsSection: { group: 'general', titleKey: 'settings.mineDevices.title', Page },
    },
  ]

  function registerFake(): void {
    registerCatalogHostPlugin(plugin, { contributions })
    applyHostPlugin('fake-devices')
  }

  it('isSettingsPage accepts plugin pages only while a section is registered', () => {
    resetHostPluginRuntimeForTests()
    try {
      assert.equal(isSettingsPage('plugin:fake-early'), false)
      registerFake()
      assert.equal(isSettingsPage('plugin:fake-early'), true)
      assert.equal(isSettingsPage('plugin:missing'), false)
    } finally {
      resetHostPluginRuntimeForTests()
    }
    assert.equal(isSettingsPage('plugin:fake-early'), false)
  })

  it('settingsParent puts devices-group plugin pages under the device hub', () => {
    resetHostPluginRuntimeForTests()
    try {
      registerFake()
      assert.equal(settingsParent('plugin:fake-early'), 'device-connections')
      assert.equal(settingsParent('plugin:fake-general'), 'root')
      assert.equal(settingsParent('plugin:missing'), 'root')
    } finally {
      resetHostPluginRuntimeForTests()
    }
  })

  it('the device hub lists devices-group sections in order', () => {
    resetHostPluginRuntimeForTests()
    try {
      registerFake()
      const ids = listSettingsSections(collectHostRuntimeInput())
        .filter((section) => section.group === 'devices')
        .map((section) => section.id)
      assert.deepEqual(ids, ['plugin:fake-early', 'plugin:fake-late'])
    } finally {
      resetHostPluginRuntimeForTests()
    }
  })
})

describe('language entry at the settings root', () => {
  it('lives under root, not under personalization', () => {
    assert.ok(settingsRegistryChildren('root').some((r) => r.id === 'language'))
    assert.ok(
      !settingsRegistryChildren('personalization').some((r) => r.id === 'language'),
    )
  })

  it('is found by search in either language', () => {
    const hay = (term: string) =>
      searchableSettingsRoutes().some(
        (r) =>
          r.id === 'language' &&
          (r.searchTerms ?? []).some((s) => s.toLowerCase().includes(term)),
      )
    for (const term of ['language', '语言', 'english', '中文']) {
      assert.ok(hay(term), term)
    }
  })

  it('root renders language first with an icon on every root hub row', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const view = readSettingsViewSources()
    assert.match(view, /settingsRootGroups\(/)
    assert.match(view, /hasDeviceSection/)
    assert.match(view, /contributedNavRows\([\s\S]*new Set<SettingsPage>\(\['modules'\]\)/)
    assert.match(view, /leading=\{parent === 'root' \? settingsRootIcon\(item\.id\)/)
    const icons = readFileSync(
      join(here, '../components/SettingsRootIcon.tsx'),
      'utf8',
    )
    for (const id of [
      "'online-account'",
      'language',
      'personalization',
      'ai',
      'modules',
      "'device-connections'",
      'privacy',
      "'data-privacy'",
      "'help-feedback'",
      'about',
      "'developer-hub'",
    ]) {
      assert.ok(icons.includes(`${id}:`), id)
    }
    const identityCard = readFileSync(
      join(here, '../components/online-settings/OnlineIdentityCard.tsx'),
      'utf8',
    )
    assert.match(identityCard, /leading=\{settingsRootIcon\('online-account'\)\}/)
    assert.ok(identityCard.includes("detail={identity.showLogin ? t('settings.cloud.account.login') : identity.title}"))
    assert.doesNotMatch(identityCard, /preview=/)
  })

  it('root hub icons are plain neutral glyphs without a tinted plate', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const css = readSettingsCss()
    const block = css.match(/\.settings-root-icon\s*\{([^}]*)\}/)
    assert.ok(block, 'settings-root-icon rule')
    assert.doesNotMatch(block[1], /background|border-radius/)
    assert.doesNotMatch(block[1], /--color-accent/)
  })
})

describe('settingsNav', () => {
  it('isSettingsPage accepts known ids', () => {
    assert.equal(isSettingsPage('root'), true)
    assert.equal(isSettingsPage('account-cloud'), true)
    assert.equal(isSettingsPage('personalization'), true)
    assert.equal(isSettingsPage('ai-input'), true)
    assert.equal(isSettingsPage('device-connections'), true)
    assert.equal(isSettingsPage('data-privacy'), true)
    assert.equal(isSettingsPage('privacy'), true)
    assert.equal(isSettingsPage('help-feedback'), true)
    assert.equal(isSettingsPage('about'), true)
    assert.equal(isSettingsPage('ai'), true)
    assert.equal(isSettingsPage('modules'), true)
    assert.equal(isSettingsPage('modules-item'), true)
    assert.equal(isSettingsPage('speech'), true)
    assert.equal(isSettingsPage('speech-input'), true)
    assert.equal(isSettingsPage('speech-output'), true)
    assert.equal(isSettingsPage('speech-input-item'), true)
    assert.equal(isSettingsPage('speech-output-item'), true)
    assert.equal(isSettingsPage('speech-mic'), true)
    assert.equal(isSettingsPage('speech-advanced'), true)
    assert.equal(isSettingsPage('speech-engine'), true)
    assert.equal(isSettingsPage('speech-emotion-engine'), true)
    assert.equal(isSettingsPage('keyboard'), true)
    assert.equal(isSettingsPage('ai-ondevice'), true)
    assert.equal(isSettingsPage('ai-ondevice-model'), true)
    assert.equal(isSettingsPage('ai-ondevice-image'), true)
    assert.equal(isSettingsPage('online-experience'), true)
    assert.equal(isSettingsPage('online-uploads'), true)
    assert.equal(isSettingsPage('online-pair-inbox'), true)
    assert.equal(isSettingsPage('online-privacy'), true)
    assert.equal(isSettingsPage('online-official-features'), true)
    assert.equal(isSettingsPage('gateway-agent-mcp'), true)
    assert.equal(isSettingsPage('developer-hub'), true)
    assert.equal(isSettingsPage('developer'), true)
    assert.equal(isSettingsPage('developer-sessions'), true)
    assert.equal(isSettingsPage('developer-session'), true)
    assert.equal(isSettingsPage('mascot'), false)
    assert.equal(isSettingsPage('studio-chrome'), true)
    assert.equal(isSettingsPage('studio-harness'), true)
    assert.equal(isSettingsPage('home-appearance'), true)
    assert.equal(isSettingsPage('appearance'), true)
    assert.equal(isSettingsPage('transition-speed'), true)
    assert.equal(isSettingsPage('wallpaper'), true)
    assert.equal(isSettingsPage('icon-plate'), true)
    assert.equal(isSettingsPage('icon-look'), true)
    assert.equal(isSettingsPage('create-prefs'), true)
    assert.equal(isSettingsPage('archived'), true)
    assert.equal(isSettingsPage('storage'), true)
    assert.equal(isSettingsPage('local-data'), true)
    assert.equal(isSettingsPage('network-audit'), true)
    assert.equal(isSettingsPage('credits'), true)
    assert.equal(isSettingsPage('licenses'), true)
    assert.equal(isSettingsPage('help'), true)
    assert.equal(isSettingsPage('help-section'), true)
    assert.equal(isSettingsPage('help-article'), true)
    assert.equal(isSettingsPage('connect'), true)
    assert.equal(isSettingsPage('weixin-clawbot'), false)
    assert.equal(isSettingsPage('openclaw-weixin'), false)
    assert.equal(isSettingsPage('nope'), false)
    assert.equal(isSettingsPage(null), false)
  })

  it('settingsParent walks one level', () => {
    assert.equal(settingsParent('root'), 'root')
    assert.equal(settingsParent('account-cloud'), 'root')
    // Legacy aliases canonicalize before parent walk (account-cloud → online-account).
    assert.equal(settingsParent('online-official-features'), 'root')
    assert.equal(settingsParent('backup'), 'root')
    assert.equal(settingsParent('personalization'), 'root')
    assert.equal(settingsParent('ai-input'), 'root')
    assert.equal(settingsParent('device-connections'), 'root')
    assert.equal(settingsParent('data-privacy'), 'root')
    assert.equal(settingsParent('help-feedback'), 'root')
    assert.equal(settingsParent('about'), 'root')
    assert.equal(settingsParent('language'), 'root')
    assert.equal(settingsParent('privacy'), 'root')
    assert.equal(settingsParent('ai'), 'root')
    assert.equal(settingsParent('modules'), 'root')
    assert.equal(settingsParent('modules-item'), 'modules')
    // Orphan speech hubs canonicalize to modules / root.
    assert.equal(settingsParent('speech'), 'root')
    assert.equal(settingsParent('speech-input'), 'root')
    assert.equal(settingsParent('speech-output'), 'root')
    assert.equal(settingsParent('speech-input-item'), 'modules')
    assert.equal(settingsParent('speech-output-item'), 'modules')
    assert.equal(settingsParent('speech-mic'), 'modules')
    assert.equal(settingsParent('speech-advanced'), 'modules')
    assert.equal(settingsParent('speech-engine'), 'modules')
    assert.equal(settingsParent('speech-emotion-engine'), 'modules')
    assert.equal(settingsParent('keyboard'), 'developer-hub')
    assert.equal(settingsParent('ondevice-memory'), 'modules')
    assert.equal(settingsParent('ai-purpose'), 'ai')
    assert.equal(
      searchableSettingsRoutes().some((route) => route.id === 'ai-purpose'),
      false,
    )
    assert.equal(settingsParent('ai-provider'), 'ai')
    assert.equal(settingsParent('ai-provider-model'), 'ai-provider')
    // Legacy effort / online aliases: parent of the canonical page.
    assert.equal(settingsParent('ai-effort'), 'root')
    assert.equal(settingsParent('ai-ondevice'), 'root')
    assert.equal(settingsParent('ai-ondevice-model'), 'modules')
    assert.equal(settingsParent('ai-ondevice-image'), 'root')
    assert.equal(settingsParent('ai-effort-cap'), 'root')
    assert.equal(settingsParent('gateway-agent-mcp'), 'gateway-agent')
    assert.equal(settingsParent('gateway-agent'), 'gateway')
    assert.equal(settingsParent('gateway-packages'), 'gateway')
    assert.equal(settingsParent('online'), 'root')
    assert.equal(settingsParent('online-privacy'), 'privacy')
    assert.equal(settingsParent('online-experience'), 'privacy')
    assert.equal(settingsParent('online-account'), 'root')
    assert.equal(settingsParent('online-legal'), 'about')
    assert.equal(settingsParent('online-data'), 'help-feedback')
    assert.equal(settingsParent('online-journal'), 'online-data')
    assert.equal(settingsParent('online-webhook'), 'developer-hub')
    assert.equal(settingsParent('online-app-backup'), 'data-privacy')
    assert.equal(settingsParent('local-data'), 'data-privacy')
    // Without online-connection visibility, both canonicalize to online-account → parent root.
    assert.equal(settingsParent('online-pair-inbox'), 'root')
    assert.equal(settingsParent('online-connection'), 'root')
    assert.equal(settingsParent('online-official-features'), 'root')
    assert.equal(settingsParent('developer-hub'), 'root')
    assert.equal(settingsParent('developer'), 'developer-hub')
    assert.equal(settingsParent('developer-sessions'), 'developer-hub')
    assert.equal(settingsParent('developer-session'), 'developer-sessions')
    assert.equal(settingsParent('studio-chrome'), 'root')
    assert.equal(settingsParent('harness'), 'developer-hub')
    assert.equal(settingsParent('studio-harness'), 'developer-hub')
    assert.equal(settingsParent('appAccess'), 'developer-hub')
    assert.equal(settingsParent('home-appearance'), 'personalization')
    assert.equal(settingsParent('appearance'), 'personalization')
    assert.equal(settingsParent('transition-speed'), 'personalization')
    assert.equal(settingsParent('wallpaper'), 'personalization')
    assert.equal(settingsParent('icon-plate'), 'personalization')
    assert.equal(settingsParent('icon-look'), 'personalization')
    assert.equal(settingsParent('create-prefs'), 'personalization')
    assert.equal(settingsParent('archived'), 'root')
    assert.equal(settingsParent('local-data'), 'data-privacy')
    assert.equal(settingsParent('storage'), 'data-privacy')
    assert.equal(settingsParent('network-audit'), 'privacy')
    assert.equal(settingsParent('gateway-audit'), 'gateway')
    assert.equal(settingsParent('credits'), 'about')
    assert.equal(settingsParent('licenses'), 'about')
    assert.equal(settingsParent('help'), 'root')
    assert.equal(settingsParent('help-section'), 'root')
    assert.equal(settingsParent('help-article'), 'root')
    assert.equal(settingsParent('connect'), 'root')
    assert.equal(settingsParent('gateway'), 'developer-hub')
  })

  it('settingsDepth counts nesting', () => {
    assert.equal(settingsDepth('root'), 0)
    assert.equal(settingsDepth('personalization'), 1)
    assert.equal(settingsDepth('ai-input'), 1)
    assert.equal(settingsDepth('language'), 1)
    // Legacy `online` canonicalizes to data-privacy (depth 1).
    assert.equal(settingsDepth('online'), 1)
    assert.equal(settingsDepth('online-privacy'), 2)
    assert.equal(settingsDepth('online-account'), 1)
    assert.equal(settingsDepth('online-journal'), 3)
    assert.equal(settingsDepth('ai-purpose'), 2)
    assert.equal(settingsDepth('ai-provider'), 2)
    // Legacy on-device AI pages canonicalize under modules.
    assert.equal(settingsDepth('ai-ondevice-image'), 1)
    assert.equal(settingsDepth('ai-provider-model'), 3)
    // Legacy effort pages canonicalize to ai (depth 1).
    assert.equal(settingsDepth('ai-effort-cap'), 1)
    // Legacy `connect` / `help*` canonicalize to their hubs (depth 1).
    assert.equal(settingsDepth('connect'), 1)
    assert.equal(settingsDepth('help'), 1)
    assert.equal(settingsDepth('help-section'), 1)
    assert.equal(settingsDepth('help-article'), 1)
    assert.equal(settingsDepth('gateway'), 2)
    assert.equal(settingsDepth('gateway-agent-other'), 4)
    assert.ok(settingsDepth('ai-provider-model') > settingsDepth('ai-provider'))
    assert.equal(settingsDepth('ai-effort-cap'), settingsDepth('ai-effort'))
    assert.equal(settingsDepth('developer-hub'), 1)
    assert.equal(settingsDepth('developer'), 2)
    assert.equal(settingsDepth('developer-sessions'), 2)
    assert.equal(settingsDepth('developer-session'), 3)
    assert.equal(settingsDepth('harness-rules'), 3)
    assert.equal(settingsDepth('application-update-auto'), 3)
    // online-experience canonicalizes to online-privacy (same depth).
    assert.equal(settingsDepth('online-experience'), settingsDepth('online-privacy'))
    assert.ok(settingsDepth('online-privacy') > settingsDepth('root'))
    assert.ok(settingsDepth('online') > settingsDepth('root'))
  })

  it('canonicalizeSettingsPage maps legacy hubs to the current domains', () => {
    installChannelSlot({ capabilities: { 'ai.byok': 'on' } })
    assert.equal(canonicalizeSettingsPage('online'), 'data-privacy')
    assert.equal(canonicalizeSettingsPage('connect'), 'device-connections')
    assert.equal(canonicalizeSettingsPage('user'), 'online-account')
    assert.equal(canonicalizeSettingsPage('user-privacy'), 'data-privacy')
    assert.equal(canonicalizeSettingsPage('user-diag'), 'data-privacy')
    assert.equal(canonicalizeSettingsPage('user-account'), 'online-account')
    assert.equal(canonicalizeSettingsPage('diagnostics-journal'), 'online-journal')
    assert.equal(canonicalizeSettingsPage('diagnostics-webhook'), 'online-webhook')
    assert.equal(canonicalizeSettingsPage('online-account'), 'online-account')
    assert.equal(canonicalizeSettingsPage('online-experience'), 'online-privacy')
    assert.equal(canonicalizeSettingsPage('online-pair-inbox'), 'online-connection')
    assert.equal(canonicalizeSettingsPage('help'), 'help-feedback')
    assert.equal(canonicalizeSettingsPage('help-section'), 'help-feedback')
    assert.equal(canonicalizeSettingsPage('help-article'), 'help-feedback')
    assert.equal(canonicalizeSettingsPage('diagnostics'), 'help-feedback')
    assert.equal(canonicalizeSettingsPage('archived'), 'data-privacy')
    assert.equal(canonicalizeSettingsPage('ai-input'), 'ai')
    assert.equal(canonicalizeSettingsPage('backup'), 'data-privacy')
    assert.equal(canonicalizeSettingsPage('account-cloud'), 'online-account')
    assert.equal(canonicalizeSettingsPage('online-official-features'), 'online-account')
    assert.equal(canonicalizeSettingsPage('studio-chrome'), 'developer-hub')
    installChannelSlot(null)
  })

  it('folds the connection hub into the account hub when ai.byok is off', () => {
    installChannelSlot(null)
    assert.equal(canonicalizeSettingsPage('online-pair-inbox'), 'online-account')
    assert.equal(canonicalizeSettingsPage('online-connection'), 'online-account')
  })

  it('settingsHistoryMode pushes only a direct child', () => {
    assert.equal(settingsHistoryMode('developer-hub', 'online-webhook'), 'push')
    assert.equal(settingsHistoryMode('developer-hub', 'developer'), 'push')
    assert.equal(settingsHistoryMode('developer-sessions', 'developer-session'), 'push')
    assert.equal(settingsHistoryMode('online-data', 'online-journal'), 'push')
    assert.equal(settingsHistoryMode('online-privacy', 'online-account'), 'replace')
    assert.equal(settingsHistoryMode('root', 'online-privacy'), 'push')
    assert.equal(settingsHistoryMode('root', 'online-data'), 'push')
    assert.equal(settingsHistoryMode('online-journal', 'online-webhook'), 'replace')
    assert.equal(settingsHistoryMode('developer', 'online-webhook'), 'replace')
    assert.equal(settingsHistoryMode('online-webhook', 'online-webhook'), 'noop')
    assert.equal(settingsHistoryMode('root', 'developer-hub'), 'push')
    assert.equal(settingsHistoryMode('root', 'connect'), 'push')
    assert.equal(settingsHistoryMode('root', 'help'), 'push')
    assert.equal(settingsHistoryMode('help', 'help-section'), 'noop')
    assert.equal(settingsHistoryMode('help-section', 'help-article'), 'noop')
    assert.equal(settingsHistoryMode('connect', 'gateway'), 'push')
    // Audit page links to gateway-audit without re-parenting; depth still pushes.
    assert.equal(settingsHistoryMode('network-audit', 'gateway-audit'), 'push')
    assert.equal(settingsHistoryMode('gateway', 'gateway-audit'), 'push')
  })

  it('opens a session as a child of the sessions list, not a hub sibling', () => {
    assert.equal(settingsParent('developer-session'), 'developer-sessions')
    assert.notEqual(settingsParent('developer-session'), 'developer-hub')
    assert.equal(
      settingsHistoryMode('developer-sessions', 'developer-session'),
      'push',
    )
    assert.equal(settingsHistoryMode('root', 'online-data'), 'push')
    assert.equal(settingsHistoryMode('online-data', 'root'), 'replace')
  })

  it('settings root leaves to host home; nested pages still peel', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const src = readSettingsViewSources()
    assert.match(src, /from === 'root'/)
    assert.match(src, /leaveHostLauncherToHome\(goHostHome\)/)
    assert.match(src, /backOrHome\(goHostHome\)/)
  })

  it('peelSettingsPage walks one level and stops at root', () => {
    assert.equal(peelSettingsPage('root'), null)
    assert.equal(peelSettingsPage('online'), 'root')
    assert.equal(peelSettingsPage('online-privacy'), 'privacy')
    assert.equal(peelSettingsPage('online-account'), 'root')
    assert.equal(peelSettingsPage('online-official-features'), 'root')
    assert.equal(peelSettingsPage('online-app-backup'), 'data-privacy')
    assert.equal(peelSettingsPage('backup'), 'root')
    assert.equal(peelSettingsPage('archived'), 'root')
    assert.equal(peelSettingsPage('online-journal'), 'online-data')
    assert.equal(peelSettingsPage('online-webhook'), 'developer-hub')
    assert.equal(peelSettingsPage('developer-session'), 'developer-sessions')
    assert.equal(peelSettingsPage('connect'), 'root')
    assert.equal(peelSettingsPage('gateway'), 'developer-hub')
    assert.equal(peelSettingsPage('user'), 'root')
    assert.equal(peelSettingsPage('user-account'), 'root')
    assert.equal(peelSettingsPage('speech-input'), 'root')
    assert.equal(peelSettingsPage('speech-input-item'), 'modules')
    assert.equal(peelSettingsPage('speech-output-item'), 'modules')
    assert.equal(peelSettingsPage('speech-engine'), 'modules')
    assert.equal(peelSettingsPage('speech-emotion-engine'), 'modules')
    assert.equal(peelSettingsPage('ai-ondevice-model'), 'modules')
    assert.equal(peelSettingsPage('speech-advanced'), 'modules')
    assert.equal(peelSettingsPage('ondevice-memory'), 'modules')
    assert.equal(canonicalizeSettingsPage('speech'), 'modules')
    assert.equal(canonicalizeSettingsPage('ai-ondevice'), 'modules')
    assert.equal(canonicalizeSettingsPage('ai-ondevice-image'), 'modules')
    assert.equal(canonicalizeSettingsPage('speech-input-item'), 'modules-item')
    assert.equal(canonicalizeSettingsPage('speech-output-item'), 'modules-item')
    assert.equal(canonicalizeSettingsPage('ai-ondevice-model'), 'modules-item')
    assert.equal(canonicalizeSettingsPage('ondevice-memory'), 'modules-item')
    assert.equal(canonicalizeSettingsPage('speech-advanced'), 'modules-item')
    assert.equal(canonicalizeSettingsPage('speech-engine'), 'speech-engine')
    assert.equal(canonicalizeSettingsPage('speech-emotion-engine'), 'speech-emotion-engine')
    assert.equal(canonicalizeSettingsPage('ai-effort'), 'ai')
    assert.equal(canonicalizeSettingsPage('ai-effort-cap'), 'ai')
    assert.equal(canonicalizeSettingsPage('ai-byok-effort'), 'ai')
  })

  it('settingsPageForCapabilityRequests lands AI apps on AI', () => {
    assert.equal(
      settingsPageForCapabilityRequests([
        { connectionId: 'sepzok-llm' },
        { connectionId: 'sepzok-speech' },
      ]),
      'ai',
    )
    assert.equal(
      settingsPageForCapabilityRequests([{ connectionId: 'custom-api-1' }]),
      'gateway',
    )
    assert.equal(settingsPageForCapabilityRequests([]), 'gateway')
    assert.equal(
      settingsPageForCapabilityRequests([{ connectionId: 'sepzok-speech' }]),
      'modules',
    )
    assert.equal(
      settingsPageForCapabilityRequests([{ connectionId: 'sepzok-image' }]),
      'modules',
    )
    assert.equal(
      settingsPageForCapabilityRequests([{ connectionId: 'sepzok-reply' }]),
      'modules',
    )
    assert.equal(
      settingsPageForCapabilityRequests([{ connectionId: 'sepzok-translate' }]),
      'modules',
    )
  })

  it('settingsPageForBlockingReason maps reconcile blockers to settings pages', () => {
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'missing_service',
        serviceId: 'account.session',
      }),
      'online-account',
    )
    const cloudPage = onlineConnectionSettingsVisible()
      ? 'online-connection'
      : 'online-account'
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'missing_service',
        serviceId: 'cloud.api',
      }),
      cloudPage,
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'missing_host_plugin',
        pluginId: 'cloud-selfhost',
      }),
      cloudPage,
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'missing_service',
        serviceId: 'speech.asr',
      }),
      'modules',
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'missing_host_plugin',
        pluginId: 'speech-ime',
        space: 'speech.ime',
      }),
      'keyboard',
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'missing_service',
        serviceId: 'speech.ime',
      }),
      'keyboard',
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'missing_service',
        serviceId: 'ime.pinyin',
      }),
      'keyboard',
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'missing_host_plugin',
        pluginId: 'ime-pinyin',
        space: 'ime.pinyin',
      }),
      'keyboard',
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'exclusive_blocked',
        byPluginId: 'speech-ime',
        space: 'speech.ime',
      }),
      'keyboard',
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'missing_grant',
        connectionId: 'sepzok-llm',
      }),
      'ai',
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'missing_grant',
        connectionId: 'sepzok-speech',
      }),
      'modules',
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'missing_grant',
        connectionId: 'sepzok-reply',
      }),
      'modules',
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'missing_grant',
        connectionId: 'sepzok-image',
      }),
      'modules',
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'missing_service',
        serviceId: 'image.generate',
      }),
      'modules',
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'missing_host_plugin',
        pluginId: 'image-ondevice-sdcpp',
        space: 'image.ondevice',
      }),
      'modules',
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'missing_grant',
        connectionId: 'sepzok-ocr',
      }),
      'modules',
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'missing_grant',
        connectionId: 'sepzok-video',
      }),
      'modules',
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'missing_service',
        serviceId: 'video.edit',
      }),
      'modules',
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'missing_host_plugin',
        pluginId: 'video-edit-media3',
        space: 'video.edit',
      }),
      'modules',
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'missing_service',
        serviceId: 'vision.ocr',
      }),
      'modules',
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'missing_host_plugin',
        pluginId: 'ocr-ondevice-rapid',
        space: 'vision.ocr',
      }),
      'modules',
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'missing_grant',
        connectionId: 'sepzok-detect',
      }),
      'modules',
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'missing_service',
        serviceId: 'vision.detect',
      }),
      'modules',
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'missing_host_plugin',
        pluginId: 'home-v3',
        space: 'ui.tab.home',
      }),
      'home-appearance',
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'missing_service',
        serviceId: 'channel.weixin',
      }),
      'gateway',
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'missing_host_plugin',
        pluginId: 'weixin-clawbot',
        space: 'channel.weixin',
      }),
      'host-plugins',
    )
    assert.equal(
      settingsPageForBlockingReason({ kind: 'toggle_off' }),
      null,
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'exclusive_blocked',
        byPluginId: 'home-v3',
        space: 'ui.home',
      }),
      'home-appearance',
    )
    assert.equal(
      settingsPageForBlockingReason({
        kind: 'exclusive_blocked',
        byPluginId: 'skin-wechat',
        space: 'ui.skin',
      }),
      'appearance',
    )
  })

  it('unknown parent falls back to root', () => {
    // Cast to exercise fallback without polluting the type union at call sites.
    const orphan = 'not-a-real-page' as SettingsPage
    assert.equal(settingsParent(orphan), 'root')
  })

  it('keeps one acyclic registry for hubs, back navigation, and search', () => {
    const ids = SETTINGS_ROUTES.map((item) => item.id)
    assert.equal(new Set(ids).size, ids.length)
    for (const id of ids) {
      assert.equal(isSettingsPage(id), true, `unrecognized route: ${id}`)
      const seen = new Set<SettingsPage>()
      let current = id
      while (current !== 'root') {
        assert.equal(seen.has(current), false, `settings cycle at ${current}`)
        seen.add(current)
        current = settingsParent(current)
      }
    }

    assert.deepEqual(
      settingsRegistryChildren('root')
        .filter((item) => item.titleKey)
        .map((item) => item.id),
      [
        'personalization',
        'device-connections',
        'privacy',
        'data-privacy',
        'help-feedback',
        'about',
        'language',
        'online-account',
        'ai',
        'modules',
        'points-manage',
        'developer-hub',
      ],
    )
    assert.deepEqual(
      settingsRegistryChildren('account-cloud')
        .filter((item) => item.titleKey)
        .map((item) => item.id),
      [],
    )
    assert.deepEqual(
      settingsRegistryChildren('online-account')
        .filter((item) => item.titleKey)
        .map((item) => item.id),
      ['online-connection'],
    )
    assert.deepEqual(
      settingsRegistryChildren('backup')
        .filter((item) => item.titleKey)
        .map((item) => item.id),
      [],
    )
    assert.deepEqual(
      settingsRegistryChildren('data-privacy')
        .filter((item) => item.titleKey)
        .map((item) => item.id),
      ['online-app-backup', 'local-data'],
    )
    assert.deepEqual(
      settingsRegistryChildren('privacy')
        .filter((item) => item.titleKey)
        .map((item) => item.id),
      ['online-privacy', 'network-audit'],
    )
    assert.deepEqual(
      settingsRegistryChildren('ai-input')
        .filter((item) => item.titleKey)
        .map((item) => item.id),
      [],
    )
    assert.equal(
      searchableSettingsRoutes().some((item) => item.id === 'help-feedback'),
      true,
    )
    assert.equal(
      searchableSettingsRoutes().some((item) => item.id === 'wallpaper'),
      true,
    )
    assert.equal(
      searchableSettingsRoutes().some((item) => item.id === 'icon-plate'),
      true,
    )
    assert.equal(
      searchableSettingsRoutes().some((item) => item.id === 'icon-look'),
      true,
    )
    assert.equal(
      searchableSettingsRoutes().some((item) => item.id === 'transition-speed'),
      true,
    )
    assert.equal(
      searchableSettingsRoutes().some((item) => item.id === 'developer-hub'),
      false,
    )
    assert.equal(
      searchableSettingsRoutes().some((item) => item.id === 'host-plugins'),
      false,
    )
    assert.equal(
      searchableSettingsRoutes().some((item) => item.id === 'archived'),
      false,
    )
    assert.equal(
      searchableSettingsRoutes().some((item) => item.id === 'privacy'),
      true,
    )
    assert.equal(
      searchableSettingsRoutes().some((item) => item.id === 'ai'),
      true,
    )
    assert.equal(
      searchableSettingsRoutes().some((item) => item.id === 'modules'),
      true,
    )
    assert.equal(
      searchableSettingsRoutes().some((item) => item.id === 'network-audit'),
      true,
    )
    assert.equal(
      searchableSettingsRoutes().some((item) => item.id === 'application-update'),
      true,
    )
    assert.equal(
      searchableSettingsRoutes().some((item) => item.id === 'appVersion'),
      true,
    )
    assert.equal(
      searchableSettingsRoutes().some((item) => item.id === 'keyboard'),
      false,
    )
    assert.equal(
      searchableSettingsRoutes().some((item) => item.id === 'gateway'),
      false,
    )
    assert.equal(
      searchableSettingsRoutes().some((item) => item.id === 'ondevice-memory'),
      false,
    )
    assert.equal(isDeveloperSettingsPage('developer-hub'), true)
    assert.equal(isDeveloperSettingsPage('ai'), false)
    assert.equal(isDeveloperSettingsPage('keyboard'), true)
    assert.equal(isDeveloperSettingsPage('gateway'), true)
    assert.equal(isDeveloperSettingsPage('ondevice-memory'), false)
    const here = dirname(fileURLToPath(import.meta.url))
    const view = readSettingsViewSources()
    const modelPage = readFileSync(
      join(here, '../components/OnDeviceLlmPanel.tsx'),
      'utf8',
    )
    assert.match(modelPage, /<OnDeviceMemoryPanel \/>/)
    assert.doesNotMatch(view, /<OnDeviceMemoryPanel/)
    assert.doesNotMatch(view, /_ENGINE_PACK_ID/)
    assert.deepEqual(
      settingsRegistryChildren('developer-hub')
        .filter((item) => item.titleKey)
        .map((item) => item.id),
      [
        'host-plugins',
        'studio-harness',
        'harness',
        'appAccess',
        'developer-sessions',
        'developer',
        'online-webhook',
      ],
    )
  })

  it('renders the curated root and search from registry routes', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const src = readSettingsViewSources()
    assert.match(src, /searchableSettingsRoutes\(\)/)
    assert.match(src, /ids\.flatMap/)
    assert.match(src, /settingsRootGroups\(/)
    const gate = readFileSync(join(here, 'settings/developerGate.ts'), 'utf8')
    assert.match(gate, /export function developerOptionsUnlocked\(\): boolean \{\s*return developerModeOn\(\)\s*\}/)
    assert.match(src, /subscribeDeveloperMode\(/)
    assert.match(src, /appUpdateEnabled\(\)/)
    assert.match(src, /advancedVisible:\s*developerHubVisible\(\)/)
    assert.doesNotMatch(src, /geekLocalToolsEnabled/)
    assert.match(src, /developerHubGroupTitleKey/)
    const hubNav = readFileSync(
      join(here, 'settings/developerHubNav.ts'),
      'utf8',
    )
    assert.match(hubNav, /settings\.developerHub\.group\.debug/)
    assert.match(hubNav, /settings\.developerHub\.group\.create/)
    assert.match(hubNav, /settings\.developerHub\.group\.local/)
    assert.match(src, /contributedNavRows\(\['online-account', 'account-cloud'\]\)/)
    assert.match(src, /id === 'device-connections' && !hasDeviceSection/)
    assert.match(src, /useState\(channelOffersDeviceSettingsSection\)/)
    assert.doesNotMatch(
      src,
      /listSettingsSections\(runtimeInput\)\.some\(\s*\(section\) => section\.group === 'devices'/,
    )
    assert.doesNotMatch(src, /contributedNavRows\(\['device-connections', 'connect'\]\)/)
    assert.match(src, /developerHubNavIdsByGroup/)
    assert.match(src, /PreferOfficialCloudRow/)
    assert.match(
      src,
      /page === 'ai' \? \(\s*<PreferOfficialCloudRow/,
    )
    assert.doesNotMatch(
      src,
      /effectivePage === 'account-cloud'[\s\S]{0,400}PreferOfficialCloudRow/,
    )
    assert.match(
      src,
      /aboutHasUpdate &&\s*appUpdateEnabled\(\) &&\s*isAndroidShell\(\)/,
    )
    assert.match(src, /id === 'appVersion'\) return isAndroidShell\(\)/)
    assert.match(
      src,
      /id === 'application-update'\) return isAndroidShell\(\) && appUpdateEnabled\(\)/,
    )
    assert.doesNotMatch(
      src,
      /id === 'application-update'\)[\s\S]{0,80}geekLocalToolsEnabled\(\)/,
    )
    assert.match(src, /data-testid="settings-app-version"/)
    assert.doesNotMatch(src, /onOpenQuoin|onOpenPlay|onOpenDraw|onOpenVoxel/)
    assert.doesNotMatch(src, /openSettingsPage\('archived'\)/)
  })
})
