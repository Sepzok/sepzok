import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { assertReadablePvox } from './install.ts'

const here = path.dirname(fileURLToPath(import.meta.url))
const shellPath = path.join(here, '../../../vendor/sepzok-voxel/src/shell/VoxelShell.tsx')
const engineHere = existsSync(shellPath)

describe('voxel module back', () => {
  it('system back closes chat then leaves voxel', () => {
    const nav = readFileSync(path.join(here, '../../app/useAppNavigation.ts'), 'utf8')
    assert.match(nav, /v === 'voxel'/)
    assert.match(nav, /__sepzokVoxelBack/)
    assert.match(nav, /via: 'voxelBack'/)
    if (!engineHere) return
    const shell = readFileSync(shellPath, 'utf8')
    assert.match(shell, /__sepzokVoxelBack/)
    assert.match(shell, /if \(chatOpen\)/)
    assert.match(shell, /if \(paused\)/)
  })

  it('failed .pvox load stays visible instead of opening an empty world', () => {
    const router = readFileSync(path.join(here, '../../app/AppRouter.tsx'), 'utf8')
    const view = readFileSync(path.join(here, './VoxelStageScreen.tsx'), 'utf8')
    assert.match(router, /setVoxelLaunchError/)
    assert.match(router, /openError=\{voxelLaunchError\}/)
    assert.match(router, /opening=\{/)
    assert.match(view, /openError && !initialWorld \?/)
    assert.match(view, /voxel-open-error/)
    assert.match(view, /opening && !initialWorld/)
    assert.match(router, /setVoxelLaunchError\(\s*recordAndSoftMessage\(err/)
    assert.doesNotMatch(router, /settings\.voxel\.loadFailed/)
    assert.match(router, /voxelLaunchReady/)
    assert.match(router, /voxelContentHash\(prev\) === voxelContentHash\(bytes\)/)
    assert.match(view, /filesWithoutPrefabStarterOverlay/)
    assert.match(view, /stageGen > 0/)
    assert.match(view, /!iframeWin \|\| event\.source !== iframeWin/)
    assert.match(view, /hidePlayHud: Boolean\(overlaySrcdoc\)/)
    assert.match(view, /emptyWorld: Boolean\(overlaySrcdoc\) && !initialWorld/)
    assert.match(view, /type: 'tap'/)
    assert.match(view, /pickScreen/)
    assert.match(view, /lookDownRef/)
    assert.match(view, /getBoundingClientRect\(\)/)
    assert.match(view, /rect\.left \+ x/)
    assert.match(router, /hydrateListedApp\(listed\)/)
    assert.match(router, /setVoxelOverlayApp\(launched\)/)
    assert.doesNotMatch(
      router,
      /overlayApp=\{\s*voxelLaunchAppId\s*\?\s*apps\.find/,
    )
    const bridge = readFileSync(path.join(here, '../runtime/voxelBridge.ts'), 'utf8')
    assert.match(bridge, /onTap: function \(cb\)/)
    assert.match(bridge, /type === 'tap'/)
    if (!engineHere) return
    const shell = readFileSync(shellPath, 'utf8')
    assert.match(shell, /hidePlayHud = embedded \|\| Boolean\(host\.hidePlayHud\)/)
    assert.match(shell, /hidePlayHud \? null : <div className="voxel-crosshair"/)
    assert.match(shell, /empty: Boolean\(nextHost\.emptyWorld\) && !nextHost\.initialWorld/)
    assert.match(shell, /hidePlayHud \? null : \(\s*<div className="voxel-top-actions"/)
  })

  it('sandbox remounts on world bytes identity, not a new Uint8Array of the same payload', () => {
    const host = readFileSync(
      path.join(here, '../../../src/lib/voxel/bridgeHost.ts'),
      'utf8',
    )
    assert.match(host, /VOXEL_BRIDGE_MUTATION_BURST = 64/)
    assert.doesNotMatch(host, /RATE_BURST = 8/)
    assert.match(host, /appCallTimes\.delete\(id\)/)
    if (!engineHere) return
    const shell = readFileSync(shellPath, 'utf8')
    assert.match(shell, /function initialWorldEpoch/)
    assert.match(shell, /\[worldEpoch, allowGpu\]/)
    assert.doesNotMatch(shell, /\[host\.initialWorld, allowGpu\]/)
  })

  it('rejects truncated packages before they reach the shell', () => {
    if (!engineHere) return
    assert.throws(() => assertReadablePvox(new Uint8Array([1, 2, 3])), /截断|不是 zip/)
  })
})
