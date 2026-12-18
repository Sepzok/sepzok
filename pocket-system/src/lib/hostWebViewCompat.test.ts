import { readAppSource } from '../../scripts/lib/read-app-source.mjs'
import { readComponentsCss } from '../../scripts/lib/read-styles-source.mjs'
import { readSettingsCss } from '../../scripts/lib/read-settings-css.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  MIN_HOST_CHROME_MAJOR,
  parseChromeMajorFromUa,
  resolveHostCompatLevel,
  resolveHostCompatTip,
} from './hostWebViewCompat.ts'
import { readStyleBundle } from '../styles/styleBundle.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..')

describe('hostWebViewCompat', () => {
  it('locks Chromium 97 as the host floor', () => {
    assert.equal(MIN_HOST_CHROME_MAJOR, 97)
  })

  it('parses Chrome / Chromium / Edg majors from UA', () => {
    assert.equal(
      parseChromeMajorFromUa(
        'Mozilla/5.0 (Linux; Android 11) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/97.0.4692.98 Mobile Safari/537.36',
      ),
      97,
    )
    assert.equal(
      parseChromeMajorFromUa(
        'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0.6778.135 Mobile Safari/537.36',
      ),
      131,
    )
    assert.equal(
      parseChromeMajorFromUa(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
      ),
      null,
    )
  })

  it('marks below-floor when Chrome major is under 97', () => {
    assert.equal(
      resolveHostCompatLevel({
        chromeMajor: 96,
        selectorHas: false,
        colorMix: false,
        backdropPaint: 'flat',
        androidShell: true,
      }),
      'below',
    )
    assert.equal(
      resolveHostCompatLevel({
        chromeMajor: 97,
        selectorHas: false,
        colorMix: false,
        backdropPaint: 'flat',
        androidShell: true,
      }),
      'limited',
    )
  })

  it('keeps capable Android at ok when glass paints', () => {
    assert.equal(
      resolveHostCompatLevel({
        chromeMajor: 131,
        selectorHas: true,
        colorMix: true,
        backdropPaint: 'ok',
        androidShell: true,
      }),
      'ok',
    )
    assert.equal(
      resolveHostCompatTip('ok', 'ok', true),
      null,
    )
  })

  it('tips glassFlat only for installed Android flat paint, not desktop ok', () => {
    assert.equal(resolveHostCompatTip('limited', 'flat', true), 'glassFlat')
    assert.equal(resolveHostCompatTip('ok', 'flat', false), null)
    assert.equal(resolveHostCompatTip('below', 'flat', true), 'below')
  })

  it('keeps progressive glass: ok paint lowers alpha; default stays solid plate', () => {
    const css = readComponentsCss(ROOT)
    assert.match(css, /html\[data-backdrop-paint='ok'\]/)
    assert.match(
      css,
      /Default \/ flat: strong plate when blur does not paint\. ok: light tint/,
    )
    assert.match(css, /--host-dock-glass-alpha:\s*0\.88/)
    assert.match(
      css,
      /html\[data-backdrop-paint='ok'\]\s*\{[^}]*--host-dock-glass-alpha:\s*0\.22/s,
    )
    // Must not force all hosts to opaque glass.
    assert.doesNotMatch(
      css,
      /html\[data-host-compat='ok'\][^{]*\{[^}]*--glass-plate-alpha:\s*0\.5/,
    )
  })

  it('host shell layout does not rely on :has for main pager overflow or about stack', () => {
    const chrome = readStyleBundle(join(ROOT, 'src/styles/host-chrome.css'))
    const settings = readSettingsCss()
    const app = readAppSource(ROOT)
    const about = readFileSync(join(ROOT, 'src/views/SettingsView.tsx'), 'utf8')
    assert.doesNotMatch(
      chrome,
      /\.app-shell\s*>\s*main:has\(/,
    )
    assert.match(chrome, /\.app-shell\s*>\s*main\.shell-main-live-pager/)
    assert.match(app, /shell-main-live-pager/)
    assert.match(app, /isSwipeableHostView\(view\)/)
    assert.doesNotMatch(
      settings,
      /\.settings-subpage-body:has\(/,
    )
    assert.match(settings, /\.settings-subpage-body\.settings-subpage-body--stack/)
    assert.doesNotMatch(
      settings,
      /\.settings-page-immersed:has\(/,
    )
    assert.match(about, /HostCompatNotice/)
    assert.match(about, /settings-subpage-body--stack/)
  })

  it('about shows glass flat as a weak line, not a Notice; settings root shows no glass line', () => {
    const src = readFileSync(join(ROOT, 'src/components/HostCompatNotice.tsx'), 'utf8')
    const glass = src.slice(src.indexOf('host-compat-notice-glass'))
    assert.match(src, /<p data-testid="host-compat-notice-glass" className="host-compat-note">/)
    assert.match(src, /if \(surface !== 'about'\) return null/)
    assert.equal(src.match(/<Notice\b/g)?.length, 1, 'only the below warning uses Notice')
    assert.doesNotMatch(glass, /<Notice|onDismiss|role="status"/)
    assert.doesNotMatch(src, /dismissHostCompatLimitedTip|isHostCompatLimitedDismissed/)
  })

  it('weak about line is styled in settings-compat.css at settings-about-filing size and colour', () => {
    const css = readFileSync(join(ROOT, 'src/styles/settings-compat.css'), 'utf8')
    const index = readFileSync(join(ROOT, 'src/index.css'), 'utf8')
    assert.match(
      css,
      /\.settings-about-page > \.host-compat-note \{[^}]*font-size:\s*0\.75rem[^}]*color:\s*var\(--glass-ink-muted\)/s,
    )
    assert.match(index, /@import '\.\/styles\/settings-compat\.css';/)
  })

  it('dismiss storage for the glass tip is gone from the compat module', () => {
    const compat = readFileSync(join(ROOT, 'src/lib/hostWebViewCompat.ts'), 'utf8')
    assert.doesNotMatch(compat, /dismiss|limitedDismissed/i)
  })
})

