import { readSettingsCss } from '../../../scripts/lib/read-settings-css.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { listAboutFilings, listRootFilings } from '../capability/contributions.ts'
import {
  applyHostPlugin,
  registerHostPlugin,
  resetHostPluginRuntimeForTests,
  type HostRuntimeInput,
} from '../capability/context.ts'
import { resolveActive } from '../capability/hostPluginState.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..')
const PLUGIN_ID = 'filing-test'

afterEach(() => {
  resetHostPluginRuntimeForTests()
})

describe('about filing footer', () => {
  it('renders installed footer links and nothing when none are installed', () => {
    const src = readFileSync(join(ROOT, 'src/views/settings/kernelPages.tsx'), 'utf8')
    const view = readFileSync(join(ROOT, 'src/views/SettingsView.tsx'), 'utf8')
    const css = readSettingsCss()
    assert.match(src, /className="settings-about-page"/)
    assert.match(view, /listAboutFilings\(runtimeInput\)/)
    assert.match(src, /className="settings-about-filing"/)
    assert.match(src, /data-testid="settings-about-filing"/)
    assert.match(src, /href=\{filing\.href\}/)
    assert.match(src, /\{filing\.number\}/)
    assert.match(src, /aria-label=\{t\(filing\.labelKey\)\}/)
    assert.doesNotMatch(src, /ICP备\d/)
    assert.doesNotMatch(src, /SettingsActionRow[\s\S]*settings-about-filing/)
    assert.match(css, /\.settings-about-page \{[^}]*flex-direction:\s*column[^}]*min-height:\s*100%/s)
    assert.match(
      css,
      /\.settings-about-filing \{[^}]*margin-top:\s*auto[^}]*color:\s*var\(--color-text-muted\)/s,
    )
    assert.deepEqual(listAboutFilings({} as HostRuntimeInput), [])
  })

  it('renders root footer filings at the settings root bottom and nothing when none are installed', () => {
    const rootSrc = readFileSync(join(ROOT, 'src/views/SettingsView.tsx'), 'utf8')
    const css = readSettingsCss()
    assert.match(rootSrc, /listRootFilings\(runtimeInput\)/)
    assert.match(rootSrc, /className="settings-root-filing"/)
    assert.match(rootSrc, /data-testid="settings-root-filing"/)
    assert.match(rootSrc, /href=\{filing\.href\}/)
    assert.match(css, /\.settings-root-filing \{[^}]*color:\s*var\(--color-text-muted\)/s)
    assert.deepEqual(listRootFilings({} as HostRuntimeInput), [])
  })

  it('lists a footer only after the plugin is applied', () => {
    registerHostPlugin({
      id: PLUGIN_ID,
      kind: 'capability',
      space: 'capability-filing',
      provides: [],
      requires: [],
      layer: 'L2',
      titleKey: 'settings.hostPlugin.appFiling.title',
      summaryKey: 'settings.hostPlugin.appFiling.summary',
      resolveState: resolveActive,
      contributions: [
        {
          point: 'settings.aboutFooter',
          id: 'filing',
          pluginId: PLUGIN_ID,
          order: 10,
          aboutFooter: {
            labelKey: 'settings.about.filingLabel',
            number: 'TEST-FILING',
            href: 'https://example.test/filing',
            keywords: ['filing'],
          },
        },
        {
          point: 'settings.rootFooter',
          id: 'filing-root',
          pluginId: PLUGIN_ID,
          order: 10,
          rootFooter: {
            labelKey: 'settings.about.filingLabel',
            number: 'TEST-FILING',
            href: 'https://example.test/filing',
            keywords: ['filing'],
          },
        },
      ],
    })
    assert.deepEqual(listAboutFilings({} as HostRuntimeInput), [])
    assert.deepEqual(listRootFilings({} as HostRuntimeInput), [])
    applyHostPlugin(PLUGIN_ID)
    assert.deepEqual(listAboutFilings({} as HostRuntimeInput), [
      {
        id: 'filing',
        pluginId: PLUGIN_ID,
        labelKey: 'settings.about.filingLabel',
        number: 'TEST-FILING',
        href: 'https://example.test/filing',
        keywords: ['filing'],
        order: 10,
      },
    ])
    assert.deepEqual(listRootFilings({} as HostRuntimeInput), [
      {
        id: 'filing-root',
        pluginId: PLUGIN_ID,
        labelKey: 'settings.about.filingLabel',
        number: 'TEST-FILING',
        href: 'https://example.test/filing',
        keywords: ['filing'],
        order: 10,
      },
    ])
  })
})
