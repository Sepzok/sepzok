import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { LauncherPreview } from '../../components/LauncherPreview'
import { LAUNCHER_ICON_LOOK_RANGE } from '../../lib/hostLauncherIconLook.ts'
import { settingsEn } from '../../lib/i18n/locales/en/settings.ts'
import { settingsZh } from '../../lib/i18n/locales/zh-CN/settings.ts'
import { KERNEL_SETTINGS_PAGE_IDS } from './kernelPages.tsx'

const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '../../..')

function readRepo(rel: string): string {
  return readFileSync(join(repo, rel), 'utf8')
}

const ICON_LOOK_KEYS = [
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

describe('launcher icon look settings', () => {
  it('registers icon-look on the kernel page id set and title map', () => {
    assert.ok(
      (KERNEL_SETTINGS_PAGE_IDS as readonly string[]).includes('icon-look'),
      'kernel page ids include icon-look',
    )

    const kernelPages = readRepo('src/views/settings/kernelPages.tsx')
    assert.match(kernelPages, /case 'icon-look':/)
    assert.match(kernelPages, /LauncherIconLookPage/)
    assert.match(kernelPages, /'icon-look':/)

    const pageTitle = readRepo('src/views/settings/pageTitle.ts')
    assert.match(pageTitle, /case 'icon-look':/)
    assert.match(pageTitle, /settings\.page\.iconLook/)

    const registry = readRepo('src/lib/settingsRegistry.ts')
    assert.match(registry, /route\('icon-look', 'personalization'/)
  })

  it('LauncherIconLookPage uses only the launcher icon look store', () => {
    const page = readRepo('src/views/settings/pages/LauncherIconLookPage.tsx')
    assert.match(page, /loadLauncherIconLook/)
    assert.match(page, /saveLauncherIconLook/)
    assert.match(page, /resetLauncherIconLook/)
    assert.match(page, /subscribeLauncherIconLook/)
    assert.doesNotMatch(page, /useState\([^)]*DEFAULT_LAUNCHER_ICON_LOOK/)
    assert.doesNotMatch(page, /hostStorage/)
  })

  it('binds range min, max, and step to LAUNCHER_ICON_LOOK_RANGE', () => {
    const page = readRepo('src/views/settings/pages/LauncherIconLookPage.tsx')
    assert.match(page, /const range = LAUNCHER_ICON_LOOK_RANGE\[control\.key\]/)
    assert.match(page, /min=\{range\.min\}/)
    assert.match(page, /max=\{range\.max\}/)
    assert.match(page, /step=\{range\.step\}/)
    assert.equal(Object.keys(LAUNCHER_ICON_LOOK_RANGE).length, 3)
  })

  it('uses the home label and its wallpaper contrast without adding launcher actions', () => {
    const preview = renderToStaticMarkup(createElement(LauncherPreview))
    assert.equal(preview.match(/class="apps-icon-name"/g)?.length, 4)
    assert.doesNotMatch(preview, /apps-icon-hit|<button/)
    const compact = renderToStaticMarkup(createElement(LauncherPreview, { compact: true }))
    assert.doesNotMatch(compact, /apps-icon-name/)

    const css = readRepo('src/styles/host-chrome/wallpaper-create.css')
    for (const tone of ['light', 'dark']) {
      const root = `html[data-host-wallpaper-tone='${tone}']`
      assert.ok(css.split('{').some((block) =>
        block.includes(`${root} .in-use-home--launcher .apps-icon-name`) &&
        block.includes(`${root} .launcher-icon-look-preview .apps-icon-name`),
      ), tone)
    }
  })

  it('keeps icon-look styles on glass and color tokens only', () => {
    const css = readRepo('src/styles/settings/settings-icon-look.css')
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, '')
    assert.doesNotMatch(bare, /#[0-9a-fA-F]{3,8}\b/)
    assert.doesNotMatch(bare, /rgba?\(\s*\d/)
    assert.match(readRepo('src/styles/settings.css'), /settings-icon-look\.css/)
  })

  it('matches zh-CN and en settings.iconLook key sets', () => {
    for (const key of ICON_LOOK_KEYS) {
      assert.ok(key in settingsZh, `${key} missing in zh-CN`)
      assert.ok(key in settingsEn, `${key} missing in en`)
    }
    const zhOnly = Object.keys(settingsZh).filter((key) => key.startsWith('settings.iconLook.'))
    const enOnly = Object.keys(settingsEn).filter((key) => key.startsWith('settings.iconLook.'))
    assert.deepEqual(
      zhOnly.sort(),
      enOnly.sort(),
      'settings.iconLook.* keys differ between locales',
    )
  })
})