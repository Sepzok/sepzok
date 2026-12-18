import { readStudioViewSource } from '../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { describe, it } from 'node:test'

describe('host status bar / window fill', () => {
  it('cold start color matches default cobalt (logo brand) skin', async () => {
    const colors = await readFile(
      new URL(
        '../../apps/mobile-shell/android/app/src/main/res/values/colors.xml',
        import.meta.url,
      ),
      'utf8',
    )
    assert.match(colors, /host_cold_start_bg">#f3f6fb</)
    assert.doesNotMatch(colors, /#d4e2ef/)
  })

  it('systemUiRpc set paints window and WebView from themeColor', async () => {
    const kt = await readFile(
      new URL(
        '../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/bridge/BridgeSystemUi.kt',
        import.meta.url,
      ),
      'utf8',
    )
    assert.match(kt, /HostWindowFill\.parseThemeColor\(themeColor\)/)
    assert.doesNotMatch(kt, /\.statusBarColor\s*=|\.setStatusBarColor\(/)
    assert.match(kt, /isAppearanceLightStatusBars = colorScheme == "light"/)
    assert.match(kt, /"clear" ->[\s\S]*?HostWindowFill\.apply\([\s\S]*?R\.color\.host_cold_start_bg/)
    for (const values of ['values', 'values-v31']) {
      const theme = await readFile(
        new URL(`../../apps/mobile-shell/android/app/src/main/res/${values}/themes.xml`, import.meta.url),
        'utf8',
      )
      assert.match(theme, /name="android:statusBarColor">@android:color\/transparent</)
    }
    assert.match(kt, /HostWindowFill\.apply\(activity,\s*activity\.webView,\s*fill\)/)
    const main = await readFile(
      new URL(
        '../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/MainActivity.kt',
        import.meta.url,
      ),
      'utf8',
    )
    assert.match(main, /HostWindowFill\.apply\(/)
  })

  it('iOS systemUi set keeps status-bar strip clear (wallpaper bleeds through)', async () => {
    const swift = await readFile(
      new URL(
        '../../apps/ios-shell/Sepzok/Shell/RootViewController.swift',
        import.meta.url,
      ),
      'utf8',
    )
    const setBlock = swift.match(
      /case "set":[\s\S]*?return ShellRpc\.ok\(\[\s*"themeColor": themeColor/,
    )?.[0]
    assert.ok(setBlock, 'missing systemUi set handler')
    assert.match(setBlock, /statusBarBackgroundView\.backgroundColor = \.clear/)
    assert.doesNotMatch(
      setBlock,
      /statusBarBackgroundView\.backgroundColor = fill/,
    )
    assert.match(setBlock, /applyHostFillColor\(fill\)/)
  })

  it('applySkin and host appearance push native window fill', async () => {
    const skin = await readFile(new URL('./skin.ts', import.meta.url), 'utf8')
    const appearance = await readFile(
      new URL('./hostAppearance.ts', import.meta.url),
      'utf8',
    )
    assert.match(skin, /pushNativeSystemUi\(\{\s*themeColor,\s*colorScheme\s*\}\)/)
    assert.match(appearance, /pushNativeSystemUi\(\{\s*themeColor,\s*colorScheme:\s*scheme\s*\}\)/)
  })

  it('Studio workbench does not apply app themeColor', async () => {
    const studio = readStudioViewSource()
    assert.match(studio, /resolveStudioStatusBarAction/)
    assert.match(studio, /action === 'restoreHost'/)
    assert.match(studio, /previewStack/)
  })
})
