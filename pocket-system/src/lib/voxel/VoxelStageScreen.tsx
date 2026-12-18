import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { VoxelShell } from 'sepzok-voxel/shell'
import 'sepzok-voxel/styles'
import './voxel.css'
import { HostToast } from '../../components/HostToast'
import { recordAndSoftMessage } from '../diagnostics/userFacingError'
import { isVoxelHostLlmReady, runVoxelHostChat, type VoxelHostChatMessage } from './hostLlm.ts'
import {
  bindVoxelStage,
  handleVoxelBridgeRequest,
  unbindVoxelStage,
  type VoxelStageHandle,
} from './bridgeHost.ts'
import { SETTINGS_VOXEL_STAGE_ID, voxelAppHasOverlay } from './identity.ts'
import { filesWithoutPrefabStarterOverlay } from '../studio/emptyStarter.ts'
import { resolveLightAppRuntimeDocumentOptions } from '../capability/lightAppRuntimeBridges.ts'
import { buildRuntimeDocument } from '../runtime.ts'
import {
  isVoxelBridgeEnvelope,
  isVoxelBridgeRequest,
} from '../runtime/voxelBridge.ts'
import { pluginRouteEnabled } from '../capability/pluginRoutes.assembled.ts'
import { useT } from '../i18n/react'
import type { ApiSettings, PocketApp } from '../../types'

interface Props {
  settings: ApiSettings
  onBack: () => void
  appId?: string | null
  overlayApp?: PocketApp | null
  initialWorld?: Uint8Array
  openError?: string
  opening?: boolean
  /** Studio preview window: hide the settings-page header. */
  chrome?: 'full' | 'stage'
  onDeliver?: (world: Uint8Array) => Promise<{ name: string; updated: boolean }>
  simulationPaused?: boolean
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

export function VoxelView({
  settings,
  onBack,
  appId,
  overlayApp,
  initialWorld,
  openError,
  opening,
  onDeliver,
  simulationPaused,
  chrome = 'full',
}: Props) {
  const t = useT()
  const [toast, setToast] = useState('')
  const [toastError, setToastError] = useState('')
  const [stageGen, setStageGen] = useState(0)
  const sandboxRef = useRef<VoxelStageHandle | null>(null)
  const lookRef = useRef<{ x: number; y: number } | null>(null)
  const lookDownRef = useRef<{ x: number; y: number } | null>(null)
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const stageAppId = appId?.trim() || SETTINGS_VOXEL_STAGE_ID
  const llmReady = useMemo(() => isVoxelHostLlmReady(settings), [settings])
  const chatCompletions = useCallback(
    (messages: VoxelHostChatMessage[], tools: unknown[]) =>
      runVoxelHostChat(settings, messages, tools),
    [settings],
  )
  const handleDeliver = useCallback(
    async (world: Uint8Array) => {
      if (!onDeliver) return
      try {
        const result = await onDeliver(world)
        setToastError('')
        setToast(
          result.updated
            ? t('settings.voxel.deliveredUpdate', { name: result.name })
            : t('settings.voxel.delivered', { name: result.name }),
        )
      } catch (err) {
        setToast('')
        setToastError(recordAndSoftMessage(err, { kind: 'host', tags: ['voxel'] }))
      }
    },
    [onDeliver, t],
  )

  const overlaySrcdoc = useMemo(() => {
    if (!overlayApp) return null
    const files = filesWithoutPrefabStarterOverlay({ ...(overlayApp.files || {}) })
    if (!voxelAppHasOverlay({ files })) return null
    const entry =
      overlayApp.entry &&
      overlayApp.entry.endsWith('.html') &&
      overlayApp.entry !== 'voxel.json' &&
      files[overlayApp.entry]
        ? overlayApp.entry
        : files['index.html']
          ? 'index.html'
          : Object.keys(files).find((path) => path.endsWith('.html')) || 'index.html'
    if (!files[entry]) return null
    try {
      return buildRuntimeDocument(files, entry, {
        ...resolveLightAppRuntimeDocumentOptions({ ...overlayApp, files }, overlayApp.id),
        voxelBridge: true,
      }).srcdoc
    } catch {
      return null
    }
  }, [overlayApp])

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { source?: string; type?: string; x?: number; y?: number } | null
      if (data?.source === 'sepzok-voxel-look') {
        const x = Number(data.x)
        const y = Number(data.y)
        if (data.type === 'pointerdown') {
          lookRef.current = { x, y }
          lookDownRef.current = { x, y }
          return
        }
        if (data.type === 'pointermove' && lookRef.current) {
          sandboxRef.current?.look((x - lookRef.current.x) * 0.008, (y - lookRef.current.y) * 0.008)
          lookRef.current = { x, y }
          return
        }
        if (data.type === 'pointerup') {
          const start = lookDownRef.current
          lookRef.current = null
          lookDownRef.current = null
          if (start && Math.hypot(x - start.x, y - start.y) < 14) {
            const iframe = iframeRef.current
            const rect = iframe?.getBoundingClientRect()
            const parentX = rect ? rect.left + x : x
            const parentY = rect ? rect.top + y : y
            const hit = sandboxRef.current?.pickScreen?.(parentX, parentY) ?? null
            const iframeWin = iframe?.contentWindow
            iframeWin?.postMessage({ source: 'sepzok-voxel', type: 'tap', hit }, '*')
          }
          return
        }
      }
      const iframeWin = iframeRef.current?.contentWindow
      if (!iframeWin || event.source !== iframeWin) return
      if (!isVoxelBridgeEnvelope(event.data)) return
      const req = event.data
      void (async () => {
        try {
          if (!pluginRouteEnabled('voxel')) throw new Error('方块世界模块未开启')
          if (!isVoxelBridgeRequest(req)) throw new Error(`未知方法：${req.method}`)
          const result = await handleVoxelBridgeRequest(
            stageAppId,
            req.method,
            (req.params || {}) as Record<string, unknown>,
          )
          replyVoxel(event.source, req.id, result)
        } catch (err) {
          replyVoxel(event.source, req.id, undefined, err instanceof Error ? err.message : String(err))
        }
      })()
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [stageAppId])

  const overlay =
    overlaySrcdoc && stageGen > 0 ? (
      <div className="voxel-overlay">
        <iframe
          key={stageGen}
          ref={iframeRef}
          title="voxel-overlay"
          srcDoc={overlaySrcdoc}
          sandbox="allow-scripts allow-forms"
          referrerPolicy="no-referrer"
        />
      </div>
    ) : null

  return (
    <div className="voxel-host">
      <HostToast message={toast} onDismiss={() => setToast('')} />
      <HostToast message={toastError} tone="error" onDismiss={() => setToastError('')} />
      {openError && !initialWorld ? (
        <p className="voxel-open-error" role="alert">
          {openError}
        </p>
      ) : opening && !initialWorld ? (
        <p className="voxel-opening" role="status">
          {t('settings.voxel.opening')}
        </p>
      ) : (
        <VoxelShell
          host={{
            kind: 'pocket',
            chrome,
            title: overlayApp?.name?.trim() || t('settings.nav.voxel'),
            onBack,
            chatCompletions: llmReady ? chatCompletions : undefined,
            initialWorld,
            onDeliver: handleDeliver,
            overlay,
            hidePlayHud: Boolean(overlaySrcdoc),
            emptyWorld: Boolean(overlaySrcdoc) && !initialWorld,
            simulationPaused,
            onSandboxReady: (sandbox) => {
              sandboxRef.current = sandbox
              bindVoxelStage(stageAppId, sandbox)
              setStageGen((n) => n + 1)
            },
            onSandboxDispose: () => {
              sandboxRef.current = null
              unbindVoxelStage(stageAppId)
            },
          }}
        />
      )}
    </div>
  )
}
