import { readAppSource } from '../../../scripts/lib/read-app-source.mjs'
import { readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { assertSiblingNotAClone } from '../vendorWorkspace.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

const engineDir = path.join(root, 'vendor/sepzok-voxel')
const engineHere = existsSync(path.join(engineDir, 'src/shell/index.ts'))

describe('sepzok-voxel vendor', () => {
  it('the public tree does not track the voxel engine', () => {
    const listed = execFileSync('git', ['ls-files', 'vendor/sepzok-voxel'], {
      cwd: root,
      encoding: 'utf8',
    })
    assert.equal(listed, '')
    if (!engineHere) return
    assertSiblingNotAClone(path.resolve(root, '../sepzok-voxel'), engineDir, 'sepzok-voxel')
  })

  it('vite.config aliases sepzok-voxel/shell without sibling fallback', () => {
    const vite = readFileSync(path.join(root, 'vite.config.ts'), 'utf8')
    assert.match(vite, /resolveVoxelRoot/)
    assert.match(vite, /vendor\/sepzok-voxel/)
    assert.match(vite, /['"]sepzok-voxel\/shell['"]/)
    assert.match(vite, /['"]sepzok-voxel\/core['"]/)
    assert.match(vite, /return vendored/)
    assert.doesNotMatch(vite, /return path\.resolve\(rootDir, '\.\.\/sepzok-voxel'\)/)
  })

  it('AppRouter lazy-loads VoxelView', () => {
    const router = readFileSync(path.join(root, 'src/app/AppRouter.tsx'), 'utf8')
    assert.match(router, /import\(['"]\.\.\/views\/voxelEntry['"]\)/)
    const entry = readFileSync(path.join(root, 'src/views/voxelEntry.ts'), 'utf8')
    assert.match(entry, /from ['"]\.\/VoxelView\.tsx['"]/)
  })

  it('VoxelView embeds sepzok-voxel/shell with kind pocket', () => {
    // e1e637baa: VoxelView.tsx re-exports the stage screen that now owns the shell embed.
    const entry = readFileSync(path.join(root, 'src/views/VoxelView.tsx'), 'utf8')
    assert.match(entry, /from ['"]\.\.\/lib\/voxel\/VoxelStageScreen\.tsx['"]/)
    const view = readFileSync(
      path.join(root, 'src/lib/voxel/VoxelStageScreen.tsx'),
      'utf8',
    )
    assert.match(view, /from ['"]sepzok-voxel\/shell['"]/)
    assert.match(view, /kind:\s*['"]pocket['"]/)
    assert.match(view, /openError/)
    assert.match(view, /overlaySrcdoc|voxel-overlay/)
    assert.match(view, /voxelAppHasOverlay/)
    assert.match(view, /filesWithoutPrefabStarterOverlay/)
    assert.match(view, /stageGen > 0/)
    assert.match(view, /key=\{stageGen\}/)
    assert.match(view, /voxelBridge: true/)
    assert.match(view, /simulationPaused/)
    const shim = readFileSync(path.join(root, 'src/lib/voxel/voxel-modules.d.ts'), 'utf8')
    assert.match(shim, /simulationPaused\?: boolean/)
    assert.doesNotMatch(view, /sepzok\.json/)
  })

  it('Studio create mounts voxel as PreviewFrame stage chrome, not the settings page', { skip: !engineHere }, () => {
    const studio = readStudioViewSource()
    const frame = readFileSync(
      path.join(root, 'src/components/PreviewFrame.tsx'),
      'utf8',
    )
    // e1e637baa: the stage is mounted by the voxel-preview plugin, not by StudioView.
    const stagePlugin = readFileSync(
      path.join(root, 'src/voxel-preview/activate.tsx'),
      'utf8',
    )
    const view = readFileSync(
      path.join(root, 'src/lib/voxel/VoxelStageScreen.tsx'),
      'utf8',
    )
    const shell = readFileSync(
      path.join(root, 'vendor/sepzok-voxel/src/shell/VoxelShell.tsx'),
      'utf8',
    )
    const host = readFileSync(
      path.join(root, 'vendor/sepzok-voxel/src/shell/host.ts'),
      'utf8',
    )
    assert.match(frame, /stage\?: ReactNode/)
    assert.match(frame, /stage \? \(\s*stage/)
    assert.match(studio, /<PreviewFrame/)
    assert.match(stagePlugin, /chrome="stage"/)
    assert.match(stagePlugin, /registerPreviewStage/)
    assert.match(stagePlugin, /appId=\{previewStorageAppId\(app\.id\)\}/)
    assert.match(studio, /stage=\{/)
    assert.doesNotMatch(studio, /voxelWorkbenchFeatures/)
    assert.match(view, /chrome = 'full'/)
    assert.match(host, /chrome\?: 'full' \| 'stage'/)
    assert.match(shell, /embedded = host\.chrome === 'stage'/)
    assert.match(shell, /if \(embedded\) return/)
    assert.match(shell, /embedded \? null : \(/)
    assert.match(shell, /className=\{`voxel-root\$\{embedded \? ' is-stage' : ''\}`\}/)
    assert.doesNotMatch(
      shell,
      /embedded \? \(\s*<header className="voxel-top"/,
    )
  })

  it('paused sandbox skips the WebGL tick so Studio can keep the Agent loop alive', { skip: !engineHere }, () => {
    const sandbox = readFileSync(
      path.join(root, 'vendor/sepzok-voxel/src/play/sandbox.ts'),
      'utf8',
    )
    const shell = readFileSync(
      path.join(root, 'vendor/sepzok-voxel/src/shell/VoxelShell.tsx'),
      'utf8',
    )
    const stagePlugin = readFileSync(
      path.join(root, 'src/voxel-preview/activate.tsx'),
      'utf8',
    )
    assert.match(sandbox, /!this\.hidden && !this\.contextLost && !this\.paused/)
    assert.match(sandbox, /constructor\(initial\?: Uint8Array, opts\?: \{ empty\?: boolean \}\)/)
    assert.match(sandbox, /if \(!initial && !opts\?\.empty\) generateIsland/)
    assert.doesNotMatch(sandbox, /if \(!initial\) generateIsland\(this\.world, 22\)/)
    assert.match(shell, /host\.simulationPaused/)
    assert.match(shell, /if \(!allowGpu\) return/)
    assert.match(shell, /if \(sandbox\.paused\) return/)
    assert.match(stagePlugin, /simulationPaused=\{Boolean\(rt\.busyRef\.current\)\}/)
  })

  it('openRun sends voxel world apps to VoxelView; library edit opens Studio', () => {
    const app = readAppSource(root)
    const library = readFileSync(path.join(root, 'src/views/LibraryView.tsx'), 'utf8')
    const swipe = readFileSync(path.join(root, 'src/app/HostSwipePage.tsx'), 'utf8')
    assert.match(app, /if \(isVoxelWorldApp\(app\)\)/)
    assert.match(app, /navigateView\('voxel'/)
    assert.match(library, /isVoxelWorldApp\(app\)/)
    assert.match(swipe, /onOpen=\{\(id, actionId\) => openRun/)
    const libraryBlock = swipe.slice(swipe.indexOf("if (view === 'library')"))
    const libPage = libraryBlock.slice(0, libraryBlock.indexOf("if (view === 'settings')"))
    assert.match(
      libPage,
      /onEditApp=\{\(app\) => openStudio\(app, \{ intent: 'edit', openChat: true \}\)\}/,
    )
    assert.doesNotMatch(libPage, /isPlayGameApp/)
    assert.doesNotMatch(libPage, /isDrawDocApp/)
    assert.doesNotMatch(libPage, /isVoxelWorldApp/)
    assert.doesNotMatch(libPage, /navigateView\('play'/)
    assert.doesNotMatch(libPage, /navigateView\('draw'/)
    assert.doesNotMatch(libPage, /navigateView\('voxel'/)
    assert.doesNotMatch(swipe, /isPlayGameApp|isDrawDocApp|isVoxelWorldApp/)
  })

  it('host modules stay shipping-cap gated with no developer unlock', () => {
    const preview = readFileSync(path.join(root, 'src/lib/distribution/hostModulePreview.ts'), 'utf8')
    assert.match(preview, /HostModuleId = .*'voxel'/)
    assert.match(preview, /capabilityOn/)
    assert.match(preview, /showHostModulePreviewSwitches[\s\S]*return false/)
    const unit = readFileSync(
      path.join(root, 'plugins/module-voxel/web/host-units/module-voxel.ts'),
      'utf8',
    )
    assert.match(unit, /hostModuleEnabled\('voxel'\)/)
    const router = readFileSync(path.join(root, 'src/app/AppRouter.tsx'), 'utf8')
    assert.match(router, /pluginRouteEnabled\('voxel'\)/)
    assert.doesNotMatch(router, /isHostModuleEnabled\('voxel'\)/)
  })

  it('play HUD is a mobile sandbox overlay, not a light form', { skip: !engineHere }, () => {
    const shell = readFileSync(
      path.join(root, 'vendor/sepzok-voxel/src/shell/VoxelShell.tsx'),
      'utf8',
    )
    const css = readFileSync(
      path.join(root, 'vendor/sepzok-voxel/src/shell/styles.css'),
      'utf8',
    )
    const sandbox = readFileSync(
      path.join(root, 'vendor/sepzok-voxel/src/play/sandbox.ts'),
      'utf8',
    )
    assert.match(css, /--voxel-glass:/)
    assert.match(css, /\.voxel-top \{\s*position:\s*absolute/s)
    assert.match(css, /\.voxel-crosshair[\s\S]*linear-gradient\(var\(--voxel-ink\)/)
    assert.doesNotMatch(css, /\.voxel-crosshair \{[^}]*border-radius:\s*50%/)
    assert.doesNotMatch(css, /background:\s*#eef2f6/)
    assert.doesNotMatch(css, /\.voxel-hotbar button[\s\S]{0,180}background:\s*#fff/)
    assert.doesNotMatch(css, /\.voxel-pause \{\s*[^}]*background:\s*#fff/)
    assert.match(css, /\.voxel-pause \{\s*position:\s*absolute;\s*inset:\s*0/s)
    assert.match(css, /\.voxel-pause-panel/)
    assert.match(css, /@media \(orientation:\s*landscape\)/)
    assert.match(css, /\.voxel-hotbar button\[data-mat='1'\]/)
    assert.match(shell, /data-act="mine"/)
    assert.match(shell, /data-act="place"/)
    assert.match(shell, /data-act="jump"/)
    assert.match(shell, /sandboxRef\.current\?\.jump\(\)/)
    assert.match(shell, /className=\{mining \? 'is-held' : ''\}/)
    assert.match(shell, /className="voxel-pause-resume"/)
    assert.match(shell, /className="voxel-slot-face"/)
    assert.match(shell, /data-mat=\{id\}/)
    assert.doesNotMatch(shell, /\{MATERIAL_LABEL\[id\]\}/)
    assert.match(sandbox, /jump\(\): void \{/)
  })
})
