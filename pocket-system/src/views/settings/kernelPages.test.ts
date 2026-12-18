import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { fileURLToPath } from 'node:url'
import { collectHostRuntimeInput } from '../../lib/capability/input.ts'
import { DEFAULT_LAUNCHER_ICON_LOOK } from '../../lib/hostLauncherIconLook.ts'
import {
  KERNEL_SETTINGS_PAGE_IDS,
  renderKernelSettingsPage,
  type KernelSettingsPageContext,
} from './kernelPages.tsx'

/** Quoted here so i18n usage scan sees keys before the page file is tracked. */
const ICON_LOOK_I18N_KEYS = [
  'settings.nav.iconLook',
  'settings.nav.iconLook.preview',
  'settings.page.iconLook',
  'settings.iconLook.default',
  'settings.iconLook.adjusted',
  'settings.iconLook.group.preview',
  'settings.iconLook.group.look',
  'settings.iconLook.glyphScale',
  'settings.iconLook.strokeWidth',
  'settings.iconLook.shadow',
  'settings.iconLook.reset',
  'settings.iconLook.preview.wallet',
  'settings.iconLook.preview.clock',
  'settings.iconLook.preview.cart',
  'settings.iconLook.preview.tools',
] as const

const EXPECTED_KERNEL_PAGE_IDS = [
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
] as const

describe('kernelPages', () => {
  it('exports the kernel settings page id set', () => {
    assert.deepEqual([...KERNEL_SETTINGS_PAGE_IDS], [...EXPECTED_KERNEL_PAGE_IDS])
  })

  const kernelContext = () => {
    return {
      registryRows: () => [],
      contributedRows: () => [],
      contributedNavRows: () => [],
      runtimeInput: collectHostRuntimeInput(),
      t: (key: string) => key,
      appearance: 'system' as const,
      transitionSpeed: 'standard' as const,
      wallpaperOn: false,
      iconPlate: 'app' as const,
      iconLook: DEFAULT_LAUNCHER_ICON_LOOK,
      aboutFilings: [],
      shellVersionName: '',
      locale: 'zh-CN' as const,
      setLocale: () => {},
      goBack: () => true,
      setMessage: () => {},
      setTransitionSpeed: () => {},
      showSettingsError: () => {},
      openSettingsPage: () => {},
    } satisfies KernelSettingsPageContext
  }

  it('previews the saved glyph scale on personalization', () => {
    const html = renderToStaticMarkup(renderKernelSettingsPage('personalization', {
      ...kernelContext(),
      iconLook: { ...DEFAULT_LAUNCHER_ICON_LOOK, glyphScale: 0.74 },
    }))
    assert.match(html, /launcher-icon-look-preview/)
    assert.match(html, /value="0.74"/)
    assert.equal((html.match(/type="range"/g) ?? []).length, 1)
  })

  it('returns null for pages outside the kernel set', () => {
    const ctx = kernelContext()
    assert.equal(renderKernelSettingsPage('ai', ctx), null)
    assert.equal(renderKernelSettingsPage('root', ctx), null)
  })

  it('device-connections hub asks for devices-group plugin rows only', () => {
    const groups: string[] = []
    const ctx = {
      ...kernelContext(),
      contributedRows: (group: string) => {
        groups.push(group)
        return []
      },
    }
    assert.notEqual(renderKernelSettingsPage('device-connections', ctx), null)
    assert.deepEqual(groups, ['devices'])
  })

  it('wraps kernel hubs in settings-stack', () => {
    const src = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), 'kernelPages.tsx'),
      'utf8',
    )
    for (const page of ['personalization', 'privacy', 'data-privacy', 'help-feedback'] as const) {
      const block = src.slice(src.indexOf(`case '${page}':`))
      assert.match(block, /settings-stack/, `${page} hub uses settings-stack`)
    }
  })

  it('icon-look copy keys are referenced from tracked settings sources', () => {
    const page = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), 'pages/LauncherIconLookPage.tsx'),
      'utf8',
    )
    const kernelPages = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), 'kernelPages.tsx'),
      'utf8',
    )
    const pageTitle = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), 'pageTitle.ts'),
      'utf8',
    )
    const registry = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), '../../lib/settingsRegistry.ts'),
      'utf8',
    )
    const preview = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../components/LauncherPreview.tsx'), 'utf8')
    const sources = `${preview}\n${page}\n${kernelPages}\n${pageTitle}\n${registry}`
    for (const key of ICON_LOOK_I18N_KEYS) {
      assert.ok(sources.includes(key), key)
    }
  })

  it('SettingsView delegates kernel subpages via renderKernelSettingsPage', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const view = readFileSync(join(here, '../SettingsView.tsx'), 'utf8')
    assert.match(view, /renderKernelSettingsPage\(/)

    const removedPageChecks = [
      'personalization',
      'privacy',
      'data-privacy',
      'help-feedback',
      'language',
      'appearance',
      'transition-speed',
      'icon-plate',
      'icon-look',
      'wallpaper',
      'create-prefs',
    ] as const
    for (const id of removedPageChecks) {
      assert.ok(
        !view.includes(`effectivePage === '${id}'`),
        `SettingsView must not branch on ${id}`,
      )
    }
  })
})