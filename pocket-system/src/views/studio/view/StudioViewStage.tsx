import { useState } from 'react'
import { HostToast } from '../../../components/HostToast'
import { StudioCaptureAnnotate } from '../../../components/StudioCaptureAnnotate'
import { recordAndKeepMessage } from '../../../lib/diagnostics/userFacingError'
import { pickedImageFromDataUrl } from '../../../lib/pickImageFiles'
import { resolveCreateRevealTap } from '../../../lib/studio/createMobileMode.ts'
import { StudioSessionProvider } from '../../../lib/studio/createSurfaceBridge.tsx'
import { StudioCreateSheetBlock } from './StudioCreateSheetBlock.tsx'
import { StudioDialogTail } from './StudioDialogTail.tsx'
import { StudioPreviewStage } from './useStudioPreviewStage.tsx'
import { StudioSessionDock } from './StudioSessionDock.tsx'
import type { StudioPluginHost } from '../../../lib/studio/studioPluginHost.ts'

type StudioViewStageProps = {
  studioBag: Record<string, any>
  pluginHost: StudioPluginHost
  showCreateSheet: boolean
  previewStack: string
  dockOpen: boolean
  dockInset: number
  captureImage: string | null
  setCaptureImage: (value: string | null) => void
  busy: boolean
  setError: (message: string, detail?: string) => void
  send: (input: Record<string, unknown>) => Promise<void>
  app: { id: string; name: string }
  tr: (key: string, ...args: unknown[]) => string
}

export function StudioViewStage({
  studioBag,
  pluginHost,
  showCreateSheet,
  previewStack,
  dockOpen,
  dockInset,
  captureImage,
  setCaptureImage,
  busy,
  setError,
  send,
  app,
  tr,
}: StudioViewStageProps) {
  const [revealToast, setRevealToast] = useState('')
  return (
    <StudioSessionProvider host={pluginHost}>
      <div
        className={`studio studio-stage${showCreateSheet ? ' is-create-sheet' : ''}${
          previewStack === 'framed' ? ' is-create-preview-framed' : ''
        }${previewStack === 'fullscreen' ? ' is-create-preview-full' : ''}`}
      >
        <StudioCreateSheetBlock model={studioBag} />
        {showCreateSheet && previewStack !== 'fullscreen' ? (
          <button
            type="button"
            className="studio-create-reveal"
            data-testid="create-reveal-app"
            aria-label={
              studioBag.createModeRunEnabled
                ? tr('studio.create.reveal')
                : tr('studio.create.revealNotReady')
            }
            onClick={() => {
              if (
                resolveCreateRevealTap({
                  runEnabled: Boolean(studioBag.createModeRunEnabled),
                }) === 'enter'
              ) {
                studioBag.openCreateRun()
                return
              }
              setRevealToast(tr('studio.create.revealNotReady'))
            }}
          />
        ) : null}
        <HostToast
          message={revealToast}
          overApp
          onDismiss={() => setRevealToast('')}
        />
        <div
          className={`studio-body${dockOpen ? ' is-dock-open' : ''}`}
          style={{
            ['--studio-dock-inset' as string]: `${dockInset}px`,
          }}
        >
          <StudioPreviewStage model={studioBag} />

          <StudioSessionDock model={studioBag} />
        </div>
        {captureImage ? (
          <StudioCaptureAnnotate
            imageDataUrl={captureImage}
            busy={busy}
            onCancel={() => setCaptureImage(null)}
            onSubmit={({ dataUrl, note }) => {
              void (async () => {
                const img = await pickedImageFromDataUrl(dataUrl, 'annotate.jpg')
                if (!img) {
                  setError(
                    recordAndKeepMessage(tr('studio.capture.fail'), tr('studio.capture.fail'), {
                      kind: 'host',
                      tags: ['studio', 'capture'],
                      appId: app.id,
                      appName: app.name,
                    }),
                  )
                  return
                }
                setCaptureImage(null)
                await send({
                  text: note,
                  images: [img],
                  skipCustomWrap: true,
                  asModify: true,
                })
              })()
            }}
          />
        ) : null}

        <StudioDialogTail model={studioBag} />
      </div>
    </StudioSessionProvider>
  )
}