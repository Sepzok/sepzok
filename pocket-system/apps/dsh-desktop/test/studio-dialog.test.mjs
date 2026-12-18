import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const repoRoot = path.resolve(root, '../..')

test('studio dialog store exposes open/close with appId', () => {
  const store = fs.readFileSync(
    path.join(root, 'src/client/studioDialogStore.ts'),
    'utf8',
  )
  assert.match(store, /export function openLightAppStudio/)
  assert.match(store, /export function closeLightAppStudio/)
  assert.match(store, /appId is required/)
  assert.match(store, /open:\s*true,\s*appId/)
  assert.match(store, /open:\s*false,\s*appId:\s*null/)
})

test('bridge builds distinct run, studio, home, and desktop URLs', () => {
  const bridge = fs.readFileSync(
    path.join(root, 'src/client/bridgeClient.ts'),
    'utf8',
  )
  assert.match(
    bridge,
    /buildRunUrl[\s\S]*pocket-dsh-run=\$\{encodeURIComponent\(appId\)\}/,
  )
  assert.match(
    bridge,
    /buildStudioUrl[\s\S]*pocket-dsh-studio=\$\{encodeURIComponent\(appId\)\}/,
  )
  assert.match(bridge, /buildHomeUrl[\s\S]*pocket-dsh-home=1/)
  assert.match(bridge, /buildDesktopUrl[\s\S]*pocket-dsh-desktop=1/)
  assert.match(bridge, /buildDesktopUrl[\s\S]*pocket-desktop-grid=1/)
})

test('host boot exposes home, studio, then run; desktop grid via query', () => {
  const boot = fs.readFileSync(
    path.join(repoRoot, 'src/lib/dshDesktopBoot.ts'),
    'utf8',
  )
  const slots = fs.readFileSync(
    path.join(repoRoot, 'src/desktop/desktopSlots.ts'),
    'utf8',
  )
  const main = fs.readFileSync(path.join(repoRoot, 'src/main.tsx'), 'utf8')
  const studio = fs.readFileSync(
    path.join(repoRoot, 'src/dsh/DshStudioApp.tsx'),
    'utf8',
  )
  const home = fs.readFileSync(
    path.join(repoRoot, 'src/dsh/DshHomeApp.tsx'),
    'utf8',
  )
  assert.match(boot, /DSH_DESKTOP_HOME_QUERY = 'pocket-dsh-home'/)
  assert.match(boot, /DSH_DESKTOP_DESKTOP_QUERY = 'pocket-dsh-desktop'/)
  assert.match(boot, /DSH_DESKTOP_STUDIO_QUERY = 'pocket-dsh-studio'/)
  assert.match(boot, /readDshDesktopStudioAppId/)
  assert.match(boot, /isDshDesktopDesktopBoot/)
  assert.match(slots, /pocket-dsh-desktop/)
  assert.match(slots, /isDesktopGridEnabled/)
  assert.match(main, /isDshDesktopHomeBoot/)
  assert.match(main, /DshHomeApp/)
  assert.match(main, /DshStudioApp/)
  const homeIdx = main.indexOf('dshHome')
  const studioIdx = main.indexOf('dshStudioId')
  const runIdx = main.indexOf('dshRunId')
  assert.ok(homeIdx >= 0 && studioIdx > homeIdx && runIdx > studioIdx)
  assert.match(studio, /initialIntent=\"edit\"/)
  assert.match(studio, /StudioSurfaceView/)
  assert.match(home, /InUseHomeView/)
  assert.match(home, /postDshHomeOpen/)
  assert.doesNotMatch(home, /sepzok-dsh-app-icon/)
  assert.doesNotMatch(studio, /selectPanel\(null\)/)
})
