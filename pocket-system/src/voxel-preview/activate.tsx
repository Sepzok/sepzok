import { Suspense } from 'react'
import { pluginRouteEnabled } from '../lib/capability/pluginRoutes.assembled.ts'
import { ideaTopicIdsFromDraft } from '../lib/studio/createImTurns.ts'
import { filesWithoutPrefabStarterOverlay, isEmptyStarterApp } from '../lib/studio/emptyStarter.ts'
import { getCreateSessionRuntime } from '../lib/studio/createSessionRuntime.ts'
import { previewStorageAppId } from '../lib/studio/previewStorage.ts'
import { studioIdeaTextFromApp, studioSurfaceDecision } from '../lib/studio/runMode.ts'
import { registerPreviewStage } from '../lib/studio/studioSlots.tsx'
import type { StudioPluginHost } from '../lib/studio/studioPluginHost.ts'
import { VoxelView } from '../lib/voxel/VoxelStageScreen.tsx'
import { isVoxelWorldApp } from '../lib/voxel/identity.ts'
import type { PocketApp } from '../types'

const STAGE_ID = 'voxel-preview'

function overlayApp(host: StudioPluginHost): PocketApp {
  const app = host.getApp()
  const rt = getCreateSessionRuntime(host)
  const previewFiles = rt.previewFilesRef?.current
  const entry = rt.previewEntryRef?.current
  const overlayFiles = filesWithoutPrefabStarterOverlay(previewFiles || app.files)
  const hasHtml = Object.keys(overlayFiles).some((path) => path.endsWith('.html'))
  return {
    ...app,
    files: overlayFiles,
    entry: hasHtml ? entry || app.entry : 'voxel.json',
  }
}

function wantsVoxelStage(host: StudioPluginHost): boolean {
  if (!pluginRouteEnabled('voxel')) return false
  const app = host.getApp()
  const draft = getCreateSessionRuntime(host).hostRef.current.getCreateDraft?.()
  const topicIds = draft ? ideaTopicIdsFromDraft(draft) : []
  const surface = studioSurfaceDecision({
    files: app.files,
    requestedCapabilities: app.requestedCapabilities,
    packageKey: app.packageKey,
    ideaText: studioIdeaTextFromApp(app),
    topicIds,
    topicId: draft?.topicId ?? null,
    allowVoxel: true,
  }).surface
  if (surface !== 'voxel' && !isVoxelWorldApp(app)) return false
  return !isEmptyStarterApp(overlayApp(host).files)
}

export function attachVoxelPreview(host: StudioPluginHost): () => void {
  let unregister: (() => void) | null = null
  const sync = () => {
    if (!wantsVoxelStage(host)) {
      unregister?.()
      unregister = null
      return
    }
    if (unregister) return
    unregister = registerPreviewStage(host, {
      id: STAGE_ID,
      order: 0,
      render: () => {
        const app = host.getApp()
        const rt = getCreateSessionRuntime(host)
        return (
          <Suspense fallback={null}>
            <VoxelView
              settings={host.getSettings()}
              onBack={() => {}}
              chrome="stage"
              appId={previewStorageAppId(app.id)}
              overlayApp={overlayApp(host)}
              simulationPaused={Boolean(rt.busyRef.current)}
            />
          </Suspense>
        )
      },
    })
  }
  const unsub = host.subscribe(sync)
  sync()
  return () => {
    unsub()
    unregister?.()
    unregister = null
  }
}
