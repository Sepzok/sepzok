/**
 * Retired host symbols. Fails when product code still references a symbol
 * this wave removed. Prints a reference report for the watch list, including
 * symbols that stay (view id `scene`) so deletion is not based on a guess.
 *
 * Usage: node scripts/check-retired-host-symbols.mjs
 *        node scripts/check-retired-host-symbols.mjs --report
 */
import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { GUARD_ROOTS, trackedSourceFiles } from './lib/tracked-source.mjs'

const root = new URL('..', import.meta.url).pathname
const reportOnly = process.argv.includes('--report')

/** Symbols this script treats as gone. A hit outside the defining file fails. */
const RETIRED = [
  {
    id: 'BottomTabBar',
    def: 'src/components/BottomTabBar.tsx',
    re: /\bBottomTabBar\b/,
  },
  {
    id: 'SceneView',
    def: 'src/views/SceneView.tsx',
    re: /\bSceneView\b/,
  },
  {
    id: 'HomeView',
    def: 'src/views/HomeView.tsx',
    re: /\bHomeView\b/,
  },
  {
    id: 'HomePresetFrame',
    def: 'src/views/HomePresetFrame.tsx',
    re: /\bHomePresetFrame\b/,
  },
  {
    id: 'MascotOrbitSlotsPanel',
    def: 'src/components/MascotOrbitSlotsPanel.tsx',
    re: /\bMascotOrbitSlotsPanel\b/,
  },
  {
    id: 'CloudSettingsPanel',
    def: 'src/components/CloudSettingsPanel.tsx',
    re: /\bCloudSettingsPanel\b/,
  },
  {
    id: 'idMigrate',
    def: 'src/lib/idMigrate/',
    re: /lib\/idMigrate|from ['"][^'"]*idMigrate/,
  },
  {
    id: 'bottom-tab-switch',
    def: 'src/components/BottomTabBar.tsx',
    re: /bottom-tab-switch/,
  },
  {
    // Components kept only as dead code; negative tests may still name them.
    id: 'retired host components',
    def: '',
    skipTests: true,
    re: /\b(NearbyStoreSyncPanel|HostHomeSearchBar|HomeHostSkeleton|SessionViewsSeatDock|shouldShowSessionViewsSeatDock|CreateGuideExamplePicker|HostChromeSlot|HomeHeaderChromeSlot|HomeWidgetCell|HomeWidgetFrame|HomeWidgetPager)\b/,
  },
  {
    // The mascot is gone from the host. It lives only in non-built-in
    // sample apps (vendor/sepzok-samples), never in host modules or slots.
    id: 'host mascot modules and slots',
    def: '',
    skipTests: true,
    re: /lib\/mascot\/|PocketMascot|MascotPopupHost|useMascotSurface|HOST_(SLOTS|SPACES)\.uiMascot|'ui\.mascot|sepzok-mascot|studio-chrome-mascot/,
  },
]

/** Reported, not failed: still part of navigation. */
const KEPT = [
  {
    id: "view id 'scene'",
    re: /['"]scene['"]/,
  },
]

const PRODUCT_EXTENSIONS = ['.ts', '.tsx', '.css', '.mjs', '.kt']

/**
 * Git-tracked product sources only. `www/` is the installed web bundle
 * (vite output). Target trees symlink it in; those bytes are not source.
 */
export function productFiles(rootDir = root) {
  return trackedSourceFiles(rootDir, PRODUCT_EXTENSIONS, GUARD_ROOTS).map((rel) =>
    join(rootDir, rel),
  )
}

function hits(re, defPrefix, skipTests, files, rootDir) {
  const found = []
  for (const abs of files) {
    const rel = relative(rootDir, abs)
    if (skipTests && /\.test\./.test(rel)) continue
    if (defPrefix && (rel === defPrefix || rel.startsWith(defPrefix))) continue
    if (rel === 'scripts/check-retired-host-symbols.mjs') continue
    const text = readFileSync(abs, 'utf8')
    if (re.test(text)) found.push(rel)
  }
  return found
}

export function retiredReferences(rootDir = root) {
  const files = productFiles(rootDir)
  return RETIRED.map((item) => ({
    id: item.id,
    found: hits(item.re, item.def, item.skipTests, files, rootDir),
  }))
}

function reportRetired(rootDir = root) {
  let failed = false
  const files = productFiles(rootDir)
  for (const item of RETIRED) {
    const found = hits(item.re, item.def, item.skipTests, files, rootDir)
    const status = found.length ? 'REFERENCED' : 'UNUSED'
    console.log(`${status}\t${item.id}\t${found.length}`)
    for (const rel of found) console.log(`  ${rel}`)
    if (found.length && !reportOnly) failed = true
  }
  for (const item of KEPT) {
    const found = hits(item.re, '', false, files, rootDir)
    console.log(`KEPT\t${item.id}\t${found.length}`)
  }
  return failed
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (reportRetired()) {
    console.error('check-retired-host-symbols: retired symbols are still referenced')
    process.exit(1)
  }
}
