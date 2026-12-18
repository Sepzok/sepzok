#!/usr/bin/env node
/**
 * Source guards for ≥~100-app catalog performance contracts.
 * Keeps batch listAppMetas, slim list rows, and chats virtualization from regressing.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readAppSource } from './lib/read-app-source.mjs'
import { readStudioCss } from './lib/read-studio-source.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

function read(rel) {
  if (rel === 'src/styles/studio.css') return readStudioCss(root)
  if (rel === 'src/App.tsx') return readAppSource(root)
  return readFileSync(join(root, rel), 'utf8')
}

function fail(message) {
  console.error(`\ncheck-catalog-scale-perf: ${message}\n`)
  process.exit(1)
}

function mustMatch(rel, re, label) {
  const src = read(rel)
  if (!re.test(src)) fail(`${rel}: missing ${label}`)
}

function mustNotMatch(rel, re, label) {
  const src = read(rel)
  if (re.test(src)) fail(`${rel}: forbidden ${label}`)
}

function main() {
  mustMatch(
    'src/lib/durableStore/tree.ts',
    /listAppMetas/,
    'DurableTree.listApps batch via vfs.listAppMetas',
  )
  mustMatch(
    'src/lib/durableStore/tree.ts',
    /LIST_APPS_READ_CONCURRENCY|mapPool/,
    'parallel fallback for missing metas',
  )
  mustNotMatch(
    'src/lib/durableStore/tree.ts',
    /async listApps\(\)[\s\S]{0,400}for\s*\(\s*const\s+id\s+of\s+ids\s*\)\s*\{\s*[\s\S]{0,120}await\s+this\.readListMeta/,
    'serial per-id await readListMeta as the only listApps path',
  )

  mustMatch(
    'src/lib/appListRow.ts',
    /createPlan:\s*_createPlan/,
    'toListAppRow strips createPlan from catalog rows',
  )
  mustMatch(
    'src/lib/appListRow.ts',
    /files:\s*_files/,
    'toListAppRow strips files bodies from catalog rows',
  )

  mustMatch(
    'src/views/library/LibraryAppsShelf.tsx',
    /VirtualHostList/,
    'chats / archive shelf uses VirtualHostList',
  )
  mustMatch(
    'src/views/library/VirtualHostList.tsx',
    /data-virtual-host-list/,
    'virtual list exposes probe attributes',
  )

  mustMatch(
    'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/store/DataStoreCore.kt',
    /"listAppMetas"/,
    'Android DataStore listAppMetas RPC',
  )
  mustMatch(
    'src/lib/durableStore/nativeVfs.ts',
    /listAppMetas/,
    'native vfs forwards listAppMetas',
  )

  mustMatch(
    'src/lib/hostProbe.ts',
    /hostProbeCatalogPerf|catalogPerf:/,
    'hostProbe.catalogPerf for device measurement',
  )
  mustMatch(
    'src/lib/diagnostics/catalogScalePerf.ts',
    /CATALOG_SCALE_LIST_APPS_WARM_MS\s*=\s*400/,
    'warm list_apps budget 400ms',
  )
  mustMatch(
    'src/lib/diagnostics/catalogScalePerf.ts',
    /CATALOG_SCALE_LISTS_READY_MS/,
    'dock→lists_ready budget',
  )
  // Identical catalog rows skip a React commit. The snapshot write stays in the
  // same breath, and icon PNG hydrate stays off this path (mustNotMatch below).
  mustMatch(
    'src/App.tsx',
    /setApps\(\(prev\) => \{\s*const merged = preferLauncherRevealInCatalog\(prev, list\)\s*if \(appsListSame\(prev, merged\)\) return prev\s*writeHomeSnapshot\(merged\)\s*return merged\s*\}\)/,
    'setApps + snapshot write without PNG hydrate on boot',
  )
  mustNotMatch(
    'src/App.tsx',
    /hydrateAppIconPngs|hydrate_icon_pngs_rest/,
    'boot path must not hydrate catalog icon PNGs',
  )
  mustMatch(
    'src/components/AppIconBadge.tsx',
    /if \(seedCatalog && icon\?\.kind === 'catalog'\) \{\s*const maskSrc = appIconMaskSrc\(icon\.id, iconLook\.strokeWidth\)/,
    'seed badges use the launcher mask',
  )
  mustMatch(
    'src/lib/appIcons/iconMaskUrl.ts',
    /if \(strokeWidth === DEFAULT_LAUNCHER_ICON_LOOK\.strokeWidth\) \{\s*return staticAppIconSrc\(trimmed\)/,
    'catalog badges paint from static SVG',
  )
  mustMatch(
    'src/components/AppIconBadge.tsx',
    /if \(seedCatalog \|\| !icon \|\| icon\.kind !== 'catalog'\) return/,
    'PNG bake skipped for seed catalog (cold path)',
  )
  mustMatch(
    'src/components/AppIconBadge.tsx',
    /Builtin catalog icons: always static SVG mask/,
    'seed badges use static SVG',
  )
  mustMatch(
    'src/lib/diagnostics/catalogScalePerf.ts',
    /CATALOG_SCALE_COLD_SWIPEABLE_MS\s*=\s*800/,
    'cold→swipeable budget 800ms',
  )
  mustMatch(
    'src/lib/diagnostics/catalogScalePerf.ts',
    /CATALOG_SCALE_CHATS_OPEN_MS\s*=\s*500/,
    'chats open budget 500ms',
  )
  mustNotMatch(
    'src/lib/hostDockFirst.ts',
    /hydrate_icon_pngs_rest/,
    'level-3 must not include icon PNG hydrate',
  )
  mustMatch(
    'src/App.tsx',
    /whenBootIdle\(\(\) => \{[\s\S]*startHostPluginRuntime/,
    'plugin_runtime on boot idle (not dock paint)',
  )
  mustNotMatch(
    'src/App.tsx',
    /whenDockInteractive\(\(\) => \{[\s\S]*startHostPluginRuntime/,
    'plugin_runtime must not run on whenDockInteractive',
  )
  mustNotMatch(
    'src/App.tsx',
    /whenBootIdle\([\s\S]{0,240}'plugin_fetch'/,
    'App boot must not schedule plugin_fetch',
  )
  mustNotMatch(
    'src/App.tsx',
    /whenBootIdle\([\s\S]{0,240}'speech_host'/,
    'App boot must not schedule speech_host',
  )
  mustNotMatch(
    'src/App.tsx',
    /whenBootIdle\([\s\S]{0,240}'sweep_keepalive'/,
    'App boot must not schedule sweep_keepalive',
  )
  mustNotMatch(
    'src/App.tsx',
    /whenBootIdle\([\s\S]{0,240}'ingest_crash'/,
    'App boot must not schedule ingest_crash on idle list',
  )
  mustMatch(
    'src/lib/hostUiLane.ts',
    /HOST_UI_COOLDOWN_MS\s*=\s*1200/,
    'idle cooldown 1200ms for slow swipe gaps',
  )
  mustMatch(
    'src/lib/hostUiLane.ts',
    /One waiter per tick/,
    'flushIdle drains one waiter per tick',
  )
  mustMatch(
    'src/lib/capability/kernel.ts',
    /export function ensureHostPluginFetch/,
    'plugin_fetch deferred via ensureHostPluginFetch',
  )
  mustNotMatch(
    'src/lib/capability/kernel.ts',
    /whenBootIdle\([\s\S]{0,240}'plugin_fetch'/,
    'kernel must not auto plugin_fetch on boot idle',
  )
  mustNotMatch(
    'src/lib/capability/kernel.ts',
    /whenBootIdle\([\s\S]{0,240}'capability_probe'/,
    'kernel must not boot-probe capability on idle',
  )
  mustNotMatch(
    'src/app/AppRouter.tsx',
    /dockPagesReady[\s\S]{0,120}hostChromeReady/,
    'dockPagesReady must not wait on plugin chrome ready',
  )
  mustMatch(
    'src/App.tsx',
    /refreshApps\(\{\s*urgent:\s*true\s*\}\)/,
    'level-2 list refresh bypasses idle lane',
  )
  mustMatch(
    'src/lib/hostDockFirst.ts',
    /markHostDockInteractive[\s\S]{0,400}afterHostPaint\(fn, name\)/,
    'whenDockInteractive drains on paint, not idle',
  )
  mustMatch(
    'src/lib/diagnostics/catalogScalePerf.ts',
    /CATALOG_SCALE_NAV_HOME_TO_CHATS_MS\s*=\s*1200/,
    'home→chats nav budget 1200ms',
  )
  mustMatch(
    'src/lib/diagnostics/catalogScalePerf.ts',
    /CATALOG_SCALE_NAV_CHATS_TO_STUDIO_MS\s*=\s*200/,
    'chats→studio nav budget 200ms (physical)',
  )
  mustMatch(
    'src/lib/diagnostics/catalogScalePerf.ts',
    /CATALOG_SCALE_NAV_STUDIO_TO_CHATS_MS\s*=\s*280/,
    'studio→chats nav budget 280ms (physical)',
  )
  mustMatch(
    'src/lib/studio/leave.ts',
    /Navigate before applyPark|confirmParkIfNeeded/,
    'studio leave confirms then navigates before applyPark',
  )
  mustMatch(
    'src/lib/diagnostics/catalogScalePerf.ts',
    /CATALOG_SCALE_NAV_CHATS_TO_HOME_MS\s*=\s*1200/,
    'chats→home nav budget 1200ms',
  )
  mustMatch(
    'src/app/useStudioLauncher.ts',
    /navigateView\('studio'\)[\s\S]{0,1200}if \(needsHydrate\)/,
    'openStudio navigates before deferred hydrate',
  )
  mustNotMatch(
    'src/app/useStudioLauncher.ts',
    /await hydrateListedApp\(picked\)/,
    'openStudio must not await hydrate before navigate',
  )
  mustMatch(
    'src/app/AppRouter.tsx',
    /hostLauncherPaneActive/,
    'library stays mounted after visit (launcher paneActive)',
  )
  mustMatch(
    'src/app/AppRouter.tsx',
    /libraryVisited/,
    'library keep-alive after first visit',
  )
  mustNotMatch(
    'src/app/AppRouter.tsx',
    /view === 'library' \? \(\s*<HostSwipePage/,
    'library must not unmount when leaving for studio',
  )
  mustMatch(
    'src/app/AppRouter.tsx',
    /Keep ShellPager mounted under library\/studio/,
    'home ShellPager stays mounted under library/studio',
  )
  mustMatch(
    'src/app/AppRouter.tsx',
    /active=\{page\.role === 'center' && !freezeHomePager\}/,
    'parked ShellPager pages are inactive',
  )
  mustMatch(
    'src/views/studio/pieces/StudioSessionHost.tsx',
    /studio-create-sheet--boot/,
    'StudioSessionHost paints boot sheet before body',
  )
  mustMatch(
    'src/views/studio/pieces/StudioSessionHost.tsx',
    /data-studio-body/,
    'StudioSessionHost marks heavy body',
  )
  mustMatch(
    'src/views/studio/pieces/StudioSessionHost.tsx',
    /parkMode === 'offscreen'/,
    'only live offscreen studio keeps body while parked',
  )
  mustMatch(
    'src/styles/studio.css',
    /\.studio-session-body\s*\{[\s\S]*?flex:\s*1\s+1\s+auto/,
    'studio-session-body stretches under session host',
  )
  mustMatch(
    'src/views/LibraryView.tsx',
    /libraryViewPropsFrozen/,
    'LibraryView freezes while inactive (catalog-scale)',
  )
  mustMatch(
    'src/views/library/libraryViewFreeze.ts',
    /!prev\.paneActive && !next\.paneActive/,
    'LibraryView freeze predicate',
  )
  mustMatch(
    'src/views/InUseHomeView.tsx',
    /homePanePropsFrozen/,
    'InUseHomeView freezes while inactive (catalog-scale)',
  )
  mustMatch(
    'src/views/home/inUseHomeModel.ts',
    /!prev\.paneActive && !next\.paneActive/,
    'InUseHomeView freeze predicate',
  )
  mustMatch(
    'src/app/HostSwipePage.tsx',
    /homeLauncherApps/,
    'home launcher apps list is memoized',
  )
  mustMatch(
    'src/lib/hostProbe.ts',
    /measureCatalogNav/,
    'hostProbe.measureCatalogNav for device nav hops',
  )
  mustMatch(
    'scripts/catalog-scale-perf.mjs',
    /best of 2/,
    'device harness takes best of two nav drives',
  )
  mustMatch(
    'scripts/catalog-scale-perf.mjs',
    /cold:best/,
    'device harness takes best of two cold boots',
  )
  mustMatch(
    'src/lib/hostProbePerf.ts',
    /studio_warm_failed|Warm one studio round-trip/,
    'measureCatalogNav warms one studio hop before timing',
  )
  mustMatch(
    'src/lib/hostProbePerf.ts',
    /studio-session-host\[data-studio-root\]/,
    'studio ready only matches foreground session host',
  )
  mustMatch(
    'src/lib/hostProbe.ts',
    /hostProbeMeasureCatalogNav[\s\S]{0,800}from '\.\/hostProbePerf\.ts'/,
    'catalog nav timing stays on the perf module',
  )
  mustNotMatch(
    'src/views/studio/StudioSurfaceView.tsx',
    /if \(!skinReady\) return null/,
    'StudioSurface must not block first paint on skin lookup',
  )
  mustMatch(
    'src/lib/studio/leave.ts',
    /Navigate before tear-down/,
    'studio leave navigates before dropSession tear-down',
  )
  mustMatch(
    'src/app/AppRouter.tsx',
    /Ignore parked while view is still studio/,
    'foreground studio ignores parked during History peel',
  )
  mustMatch(
    'src/lib/studio/session.ts',
    /!input\.isPendingCreate/,
    'idle committed studio leave parks (no same-turn unmount)',
  )

  console.log('check-catalog-scale-perf: ok')
}

main()
