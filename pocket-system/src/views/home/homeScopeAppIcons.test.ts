import { readLibraryCss } from '../../../scripts/lib/read-styles-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const homeCss = readFileSync(join(here, '../../styles/in-use-home.css'), 'utf8')
import { readInUseHomeViewSource } from './readInUseHomeViewSource.mjs'

const inUse = readInUseHomeViewSource()

describe('home scope app icons match local launcher', () => {
  it('home nodes and icon pager stay on the local launcher contract', () => {
    assert.match(inUse, /mine-home-nodes/)
    assert.match(inUse, /linked-home-nodes/)
    assert.match(inUse, /mineNodeOrigin=\{origin\}/)
    assert.doesNotMatch(inUse, /dragAxis/)
    assert.match(inUse, /recoverMinePeerLinks/)
    assert.match(inUse, /connectReplicaPeer/)
    assert.match(inUse, /visibilitychange/)

    assert.match(homeCss, /\.host-home-info-tips--linked\s*\{/)
    assert.match(homeCss, /\.host-home-info-linked-main\s*\{/)
    assert.match(homeCss, /\.home-device-menu\s*\{/)
    assert.match(homeCss, /\.linked-home-sheet-panel\s*\{/)
    assert.match(
      homeCss,
      /\.linked-home-sheet-panel\s*\{[^}]*border-radius:\s*var\(--radius-sheet\)/s,
    )
    assert.doesNotMatch(
      homeCss,
      /\.linked-home-sheet-panel\s*\{[^}]*border-radius:\s*16px/s,
    )
    assert.match(homeCss, /linked-home-sheet-panel--discover/)
    assert.match(homeCss, /linked-home-sheet-panel--connect/)
    assert.match(homeCss, /--linked-sheet-h/)
    assert.match(homeCss, /linked-home-sheet-close/)
    assert.match(homeCss, /linked-home-sheet-block--qr/)
    assert.match(homeCss, /linked-home-sheet-local-main/)
    assert.match(homeCss, /\.linked-home-grid-wrap\s*\{/)
    assert.match(homeCss, /\.linked-home-peer-trust\s*\{/)
    assert.doesNotMatch(homeCss, /\.linked-home-status\s*\{/)
    assert.match(inUse, /onInfoChrome=\{setLinkedChrome\}/)
    assert.match(inUse, /linkedChrome/)
    assert.match(inUse, /publishHomeDeviceDock/)
    assert.match(inUse, /chromeOnly=\{hasLinkedNodes\}/)
    assert.doesNotMatch(inUse, /CloudHomePanel/)

    const pager = readFileSync(
      join(here, '../../components/LibraryAppsScreenPager.tsx'),
      'utf8',
    )
    const libraryCss = readLibraryCss()
    // Icon pager is horizontal-only; pan-y leaves vertical for node snap.
    assert.doesNotMatch(pager, /dragAxis/)
    assert.match(
      libraryCss,
      /\.apps-screen-pager\s*\{[^}]*touch-action:\s*pan-y/s,
    )
    assert.doesNotMatch(libraryCss, /data-drag-axis/)
    // External chrome owns dots when onPageMeta is set — no second row.
    assert.match(pager, /onPageMeta \? null : canPage/)
    assert.match(
      homeCss,
      /\.linked-home-shell-chrome \.linked-home-share-need-entry\s*\{[^}]*display:\s*none/s,
    )
    assert.match(homeCss, /\.linked-home-empty-state\s*\{/)
    assert.match(homeCss, /\.linked-home-open-progress-track\s*\{/)
    assert.match(homeCss, /linked-home-open-progress-slide/)
  })

  it('home does not mount the retired cloud library panel', () => {
    assert.doesNotMatch(inUse, /CloudHomePanel/)
    assert.match(inUse, /onGoSettings/)
  })
})
