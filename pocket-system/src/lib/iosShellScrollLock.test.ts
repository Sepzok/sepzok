import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { readStyleBundle } from '../styles/styleBundle.ts'

const here = dirname(fileURLToPath(import.meta.url))
const rootVc = readFileSync(
  join(here, '../../apps/ios-shell/Sepzok/Shell/RootViewController.swift'),
  'utf8',
)

const bridge = readFileSync(
  join(here, '../../apps/ios-shell/Sepzok/Shell/BridgeScript.swift'),
  'utf8',
)

describe('ios-shell WK host scroll lock', () => {
  it('disables outer UIScrollView so contentOffset cannot leave a bottom gap', () => {
    assert.match(rootVc, /scrollView\.isScrollEnabled\s*=\s*false/)
    assert.match(rootVc, /func pinHostScrollToTop\s*\(/)
    assert.match(rootVc, /setContentOffset\(\.zero/)
    assert.match(rootVc, /contentInset\s*=\s*\.zero/)
  })

  it('pins contentOffset and zoom on focus scroll (UIScrollViewDelegate)', () => {
    assert.match(rootVc, /scrollView\.delegate\s*=\s*self/)
    assert.match(rootVc, /UIScrollViewDelegate/)
    assert.match(rootVc, /func scrollViewDidScroll/)
    assert.match(rootVc, /func scrollViewDidZoom/)
    assert.match(rootVc, /minimumZoomScale\s*=\s*1/)
    assert.match(rootVc, /maximumZoomScale\s*=\s*1/)
    assert.match(rootVc, /setZoomScale\(1/)
  })

  it('injects native layout height so --vvh can fill under the home indicator', () => {
    assert.match(bridge, /--ios-layout-height/)
    assert.match(bridge, /setProperty\('--vvh'/)
    assert.match(rootVc, /layoutHeight:\s*layoutHeight/)
    assert.match(rootVc, /viewDidLayoutSubviews/)
  })

  it('sizes ios-shell html/body and wallpaper to --vvh (not short 100%)', () => {
    const host = readStyleBundle(join(here, '../styles/host-chrome.css'))
    assert.match(
      host,
      /html\.ios-shell,\s*html\.ios-shell body\s*\{[^}]*height:\s*var\(--vvh/s,
    )
    assert.match(
      host,
      /html\.ios-shell\[data-host-wallpaper\]::before\s*\{[^}]*min-height:\s*var\(--ios-layout-height/s,
    )
  })
})
