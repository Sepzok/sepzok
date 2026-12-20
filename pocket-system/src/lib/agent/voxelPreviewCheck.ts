import { VoxelAgent } from 'sepzok-voxel/agent'
import { VoxelWorld } from 'sepzok-voxel/core'
import { generateIsland } from 'sepzok-voxel/world'
import type { AppFileMap, PocketApp } from '../../types.ts'
import {
  bindVoxelStage,
  handleVoxelBridgeRequest,
  unbindVoxelStage,
  type VoxelStageHandle,
} from '../voxel/bridgeHost.ts'
import { filesWithoutPrefabStarterOverlay } from '../studio/emptyStarter.ts'
import {
  isVoxelWorldApp,
  PVOX_FILE,
  voxelAppHasOverlay,
} from '../voxel/identity.ts'
import {
  filesOverlayBuildsWorld,
  voxelWorldBuildGateMessage,
  VOXEL_WORLD_BUILD_GATE_ZH,
} from '../voxel/overlayContract.ts'
import {
  isVoxelBridgeEnvelope,
  isVoxelBridgeRequest,
} from '../runtime/voxelBridge.ts'
import {
  runPreviewCheck,
  type PreviewCheckResult,
} from './previewCheck.ts'

function makeCheckSandbox(seed = 7): VoxelStageHandle {
  const world = new VoxelWorld(seed)
  generateIsland(world, 16)
  const agent = new VoxelAgent(
    world,
    () => ({
      origin: [0.5, 12, 0.5],
      direction: [0, -1, 1],
    }),
    {
      teleport() {},
      lookAt() {},
      projectMarker() {
        return { visible: true, x: 12, y: 24 }
      },
    },
  )
  return {
    world,
    agent,
    setQuality() {},
    look() {},
  }
}

function replyVoxel(
  source: MessageEventSource | null,
  id: number,
  result?: unknown,
  error?: string,
): void {
  if (!source || !('postMessage' in source)) return
  ;(source as Window).postMessage(
    { source: 'sepzok-voxel', type: 'response', id, result, error },
    '*',
  )
}

export function isVoxelPreviewWorkspace(app: {
  files?: AppFileMap
  requestedCapabilities?: PocketApp['requestedCapabilities']
  packageKey?: string
  harnessPackId?: string
}): boolean {
  if (app.harnessPackId === 'official.voxel') return true
  return isVoxelWorldApp({
    files: app.files,
    requestedCapabilities: app.requestedCapabilities,
    packageKey: app.packageKey,
  })
}

export async function runVoxelPreviewCheck(options: {
  files: AppFileMap
  entry: string
  appId: string
  recordContractVersion?: PocketApp['recordContractVersion']
  requestedCapabilities?: PocketApp['requestedCapabilities']
  packageKey?: string
  harnessPackId?: string
  waitMs?: number
}): Promise<PreviewCheckResult> {
  const host: PreviewCheckResult['previewHost'] = 'voxel'
  if (
    !isVoxelPreviewWorkspace({
      files: options.files,
      requestedCapabilities: options.requestedCapabilities,
      packageKey: options.packageKey,
      harnessPackId: options.harnessPackId,
    })
  ) {
    return {
      ok: false,
      waitMs: 0,
      previewHost: host,
      bootError: '尚未声明方块世界（sepzok-voxel + world）',
      errors: [{ type: 'error', message: '尚未声明方块世界（sepzok-voxel + world）' }],
      consoles: [],
    }
  }
  const overlayFiles = filesWithoutPrefabStarterOverlay(options.files)
  const islandGate = voxelWorldBuildGateMessage(
    options.files,
    options.harnessPackId,
    options.requestedCapabilities,
  )
  if (islandGate) {
    return {
      ok: false,
      waitMs: 0,
      previewHost: host,
      bootError: islandGate,
      errors: [{ type: 'error', message: islandGate }],
      consoles: [],
    }
  }
  if (!voxelAppHasOverlay({ files: overlayFiles })) {
    if (typeof options.files[PVOX_FILE] !== 'string') {
      return {
        ok: false,
        waitMs: 0,
        previewHost: host,
        bootError: islandGate || VOXEL_WORLD_BUILD_GATE_ZH,
        errors: [{ type: 'error', message: islandGate || VOXEL_WORLD_BUILD_GATE_ZH }],
        consoles: [],
      }
    }
    return {
      ok: true,
      waitMs: 0,
      previewHost: host,
      errors: [],
      consoles: [],
    }
  }
  if (
    typeof options.files[PVOX_FILE] !== 'string' &&
    !filesOverlayBuildsWorld(overlayFiles)
  ) {
    const blocked = islandGate || VOXEL_WORLD_BUILD_GATE_ZH
    return {
      ok: false,
      waitMs: 0,
      previewHost: host,
      bootError: blocked,
      errors: [{ type: 'error', message: blocked }],
      consoles: [],
    }
  }

  const appId = options.appId.trim() || 'studio-voxel-preview'
  const overlayEntry =
    options.entry &&
    options.entry.endsWith('.html') &&
    options.entry !== 'voxel.json' &&
    overlayFiles[options.entry]
      ? options.entry
      : overlayFiles['index.html']
        ? 'index.html'
        : Object.keys(overlayFiles).find((path) => path.endsWith('.html')) || 'index.html'
  bindVoxelStage(appId, makeCheckSandbox())
  try {
    const result = await runPreviewCheck({
      files: overlayFiles,
      recordContractVersion: options.recordContractVersion,
      requestedCapabilities: options.requestedCapabilities,
      entry: overlayEntry,
      waitMs: options.waitMs,
      previewHost: host,
      documentOptions: { voxelBridge: true },
      onParentMessage: (event) => {
        if (!isVoxelBridgeEnvelope(event.data)) return
        const req = event.data
        if (!isVoxelBridgeRequest(req)) {
          replyVoxel(event.source, req.id, undefined, `未知方法：${req.method}`)
          return
        }
        void handleVoxelBridgeRequest(
          appId,
          req.method,
          (req.params || {}) as Record<string, unknown>,
        )
          .then((value) => replyVoxel(event.source, req.id, value))
          .catch((err) =>
            replyVoxel(
              event.source,
              req.id,
              undefined,
              err instanceof Error ? err.message : String(err),
            ),
          )
      },
    })
    return { ...result, previewHost: host }
  } finally {
    unbindVoxelStage(appId)
  }
}
