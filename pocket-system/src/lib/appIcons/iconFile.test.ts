import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { APP_ICON_IDS } from './catalog.ts'
import {
  APP_ICON_FILE_DIR,
  isSeedIconMask,
  isStaticAppIconFile,
  launcherIconSurface,
  staticAppIconSrc,
} from './iconFile.ts'

const here = dirname(fileURLToPath(import.meta.url))
const filesDir = join(here, '../../../public', APP_ICON_FILE_DIR)

describe('app icon files', () => {
  it('has a committed svg mask file for every seed id', () => {
    assert.ok(APP_ICON_IDS.length >= 24)
    for (const id of APP_ICON_IDS) {
      const file = join(filesDir, `${id}.svg`)
      assert.equal(existsSync(file), true, file)
      const svg = readFileSync(file, 'utf8')
      assert.match(svg, /^<svg /)
      assert.match(svg, /stroke/i)
    }
  })

  it('masks builtin seeds without a tile, including custom ink', () => {
    assert.equal(
      isSeedIconMask({ kind: 'catalog', id: 'calendar' }),
      true,
    )
    assert.equal(
      isSeedIconMask({
        kind: 'catalog',
        id: 'calendar',
        color: '#ff0000',
      }),
      true,
    )
    assert.equal(
      isSeedIconMask({
        kind: 'catalog',
        id: 'calendar',
        background: '#fff',
      }),
      false,
    )
    assert.equal(isStaticAppIconFile({ kind: 'catalog', id: 'calendar' }), true)
    assert.match(staticAppIconSrc('calendar'), /app-icons\/calendar\.svg/)
  })

  it('paints designed launcher tiles instead of wallpaper glass', () => {
    const designed = {
      kind: 'catalog' as const,
      id: 'wallet',
      color: '#f0f5f2',
      background: '#1d3a2d',
    }
    const unplated = { kind: 'catalog' as const, id: 'wallet', color: '#f0f5f2' }
    assert.equal(
      launcherIconSurface(designed, { glass: true, plateMode: 'app' }),
      'plated',
    )
    assert.equal(
      launcherIconSurface(designed, { glass: true, forceGlass: true }),
      'glass',
    )
    assert.equal(
      launcherIconSurface(designed, {
        glass: true,
        plateMode: 'transparent',
      }),
      'glass',
    )
    assert.equal(
      launcherIconSurface(unplated, { glass: true, plateMode: 'app' }),
      'plated',
    )
    assert.equal(
      launcherIconSurface(unplated, {
        glass: true,
        plateMode: 'transparent',
      }),
      'glass',
    )
    assert.equal(launcherIconSurface(designed, { glass: false }), 'list')
    assert.equal(
      launcherIconSurface(null, { glass: true, plateMode: 'app' }),
      'plated',
    )
    assert.equal(
      launcherIconSurface(
        { kind: 'catalog', id: 'alarm-clock', background: '#112233' },
        { glass: true, plateMode: 'app' },
      ),
      'list',
    )
    const badge = readFileSync(
      join(here, '../../components/AppIconBadge.tsx'),
      'utf8',
    )
    assert.match(badge, /launcherIconSurface/)
    assert.match(badge, /forceGlass\?: boolean/)
    assert.match(badge, /loadLauncherIconPlate/)
    assert.match(badge, /subscribeLauncherIconPlate/)
    assert.match(badge, /is-plated/)
    assert.match(badge, /background\?\.trim\(\) \|\| '#ffffff'/)
    assert.match(badge, /PlatedPlaceholderMask/)
    assert.match(badge, /plated=\{plated\}/)
    assert.match(badge, /plated \|\| icon\.background\?\.trim\(\)/)
    assert.match(badge, /resolveIconPaintColor\(icon\)/)
    assert.match(badge, /is-plated/)
    assert.match(badge, /Builtin catalog icons: always static SVG mask/)
    assert.match(badge, /if \(seedCatalog \|\| !icon \|\| icon\.kind !== 'catalog'\) return/)
    const dock = readFileSync(
      join(here, '../../components/LauncherDock.tsx'),
      'utf8',
    )
    assert.match(dock, /glass/)
    assert.match(dock, /forceGlass/)
  })

  it('treats a missing list icon as the Popal placeholder, not a throw', () => {
    assert.equal(isSeedIconMask(undefined), false)
    assert.equal(isSeedIconMask(null), false)
    assert.equal(isSeedIconMask({ kind: 'catalog', id: '' }), false)
    const badge = readFileSync(
      join(here, '../../components/AppIconBadge.tsx'),
      'utf8',
    )
    assert.doesNotMatch(badge, /is-letter/)
    assert.doesNotMatch(badge, /LetterTile/)
    assert.doesNotMatch(badge, /letterFromName/)
    assert.match(badge, /DEFAULT_APP_ICON_ID/)
    assert.match(badge, /appIconMaskSrc\(DEFAULT_APP_PLACEHOLDER_ICON\.id/)
    assert.doesNotMatch(badge, /staticAppIconSrc\('folder'\)/)
    assert.match(badge, /phase === 'empty'/)
    assert.doesNotMatch(badge, /scheduleAppIconReveal/)
    assert.match(badge, /seedCatalog/)
    assert.match(
      readFileSync(join(here, '../../main.tsx'), 'utf8'),
      /BootErrorBoundary/,
    )
    const boot = readFileSync(
      join(here, '../../components/BootErrorBoundary.tsx'),
      'utf8',
    )
    assert.match(boot, /getDerivedStateFromError/)
    assert.match(boot, /HostRetryScreen/)
    assert.doesNotMatch(boot, /完全退出/)
  })
})
