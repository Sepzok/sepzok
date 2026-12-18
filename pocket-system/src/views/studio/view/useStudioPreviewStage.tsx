import { useEffect } from 'react'
import { Button } from '../../../components/Button'
import { CreateCodeRain } from '../../../components/CreateCodeRain'
import { PointsGateNotice } from '../../../components/PointsGateNotice'
import { Notice } from '../../../components/Notice'
import { ParkedComposerPortal } from '../../../components/PreviewFloatWindow'
import { PreviewFrame } from '../../../components/PreviewFrame'
import { StudioComposer } from '../../../components/StudioComposer'
import { StudioLinkedMergePanel } from '../../../components/StudioLinkedMergePanel'
import { requestOpenAppReport } from '../../../lib/diagnostics/appReport.ts'
import { isUserQuotaSoftMessage } from '../../../lib/diagnostics/userFacingError.ts'
import { isHomeApp } from '../../../lib/homes'
import { shouldOfferPackLightAppApk } from '../../../lib/player/eligibility.ts'
import { isAppShortcutPinned } from '../../../lib/shortcuts'
import { buildCodeRainSource } from '../../../lib/studio/codeRainSource'
import { setCreatePreviewMode } from '../../../lib/studio/createPreviewStack.ts'
import { detectHomeScreenOffer } from '../../../lib/studio/homeScreenOffer'
import { canStartStudioCapture } from '../../../lib/studio/previewCapture'
import { shouldUseCreateRunUnderlay } from '../../../lib/studio/createUnderlayRun.ts'
import { StudioErrorDetailFold } from '../StudioErrorDetailFold'
import {
  StudioGrantPrompt,
  StudioPortPicker,
} from './StudioAuthChrome.tsx'
import { StudioCreateUnderlayRun } from './StudioCreateUnderlayRun.tsx'
import { studioAgentPreviewHide } from '../../../lib/studioAgentNative.ts'

export function StudioPreviewStage({ model }: { model: Record<string, any> }) {
  const {
    app,
    beginStudioPreviewCapture,
    busy,
    captureBusy,
    captureImage,
    composerShared,
    createImWorking,
    createPage,
    dismissBusyNote,
    draft,
    emptyStarterPreview,
    error,
    errorDetail,
    features,
    grantPrompt,
    grantTarget,
    hostReady,
    hostStubsRef,
    isolatePreview,
    livePreviewFiles,
    leaveCreatePreview,
    nativeRain,
    onAddToHomeScreen,
    onAppChange,
    onAppsRefresh,
    onErrors,
    onGoSettings,
    createModeRunEnabled,
    overlayInspectComposer,
    overlayPreview,
    packApkReady,
    openCreateRun,
    pinHomeBusy,
    pinHomeHint,
    portPicker,
    previewCaptureEnabled,
    previewCoversList,
    previewEntry,
    previewMap,
    previewStack,
    previewUsableLatch,
    previewStageNode,
    previewRailNodes,
    rainFiles,
    reloadToken,
    repairHint,
    restoreNote,
    rewardAdBusy,
    rewardAdNote,
    rewardAdsOn,
    sessionActive,
    setCreatePage,
    setError,
    setGhostBurstDone,
    setGhostHandoff,
    setGrantPrompt,
    setGrantTarget,
    setPackTarget,
    setPinHomeHint,
    setPortPicker,
    setPreviewAttention,
    setRepairHint,
    setRestoreNote,
    showCoverRain,
    showCreateSheet,
    showGhostRain,
    startRewardAd,
    tr,
  } = model
  const useCreateRunUnderlay = shouldUseCreateRunUnderlay({
    showCreateGuide: features.showCreateGuide,
    previewStack,
  })
  useEffect(() => {
    if (!useCreateRunUnderlay) return
    studioAgentPreviewHide()
  }, [useCreateRunUnderlay])
  const previewRail = {
    onCapture: previewCaptureEnabled ? beginStudioPreviewCapture : undefined,
    captureBusy,
    captureDisabled: !canStartStudioCapture({
      busy,
      captureBusy,
      captureImage: Boolean(captureImage),
    }),
    onOpen:
      createModeRunEnabled && !emptyStarterPreview && !isHomeApp(app)
        ? openCreateRun
        : undefined,
    showPin:
      !emptyStarterPreview &&
      !isHomeApp(app) &&
      detectHomeScreenOffer() === 'pin-app' &&
      !isAppShortcutPinned(app.id),
    onPin: () => {
      void onAddToHomeScreen()
    },
    pinBusy: pinHomeBusy,
    showPack:
      !emptyStarterPreview &&
      !isHomeApp(app) &&
      shouldOfferPackLightAppApk(app) &&
      packApkReady,
    onPack: () => setPackTarget(app),
    extra:
      previewCaptureEnabled && previewRailNodes.length > 0
        ? previewRailNodes
        : undefined,
  }
  const createPreviewBind =
    showCreateSheet && !overlayPreview
      ? {
          onBack: () => leaveCreatePreview(),
          fullscreen: previewStack === 'fullscreen',
          onFullscreenChange: (full: boolean) => {
            setCreatePreviewMode(full ? 'fullscreen' : 'im')
            if (!full && createPage === 'preview') {
              setCreatePage('process')
            }
          },
        }
      : undefined
  const underlayOverlays = isolatePreview ? undefined : (
    <>
      {showCoverRain ? (
        <CreateCodeRain
          source={buildCodeRainSource({
            draft,
            messages: app.messages,
            files: rainFiles,
          })}
          label={tr('studio.preview.codeRain.label')}
          active={sessionActive}
        />
      ) : null}
      {showGhostRain ? (
        <CreateCodeRain
          variant="ghost"
          persist={busy}
          active={sessionActive}
          source={buildCodeRainSource({
            draft: '',
            messages: app.messages,
          })}
          onExhausted={() => {
            setGhostBurstDone(true)
            setGhostHandoff(false)
          }}
        />
      ) : null}
    </>
  )
  return (
    <>
        <StudioLinkedMergePanel
          app={app}
          onApplied={(next) => {
            onAppChange(next)
          }}
        />
        <div className="studio-preview-host">
          <StudioGrantPrompt
            grantPrompt={grantPrompt}
            features={features}
            grantTarget={grantTarget}
            app={app}
            setGrantPrompt={setGrantPrompt}
            setGrantTarget={setGrantTarget}
            onGoSettings={onGoSettings}
          />
          {useCreateRunUnderlay ? (
            <StudioCreateUnderlayRun
              app={app}
              files={livePreviewFiles}
              entry={previewEntry || app.entry || 'index.html'}
              reloadToken={reloadToken}
              previewUsableLatch={Boolean(previewUsableLatch)}
              showCreateSheet={showCreateSheet}
              previewStack={previewStack}
              hostReady={hostReady}
              capabilityPreview={features.preview.capability}
              shareBridge={features.preview.share}
              portsBridge={features.preview.ports}
              lanBridge={features.preview.lan}
              preferredOrientation={app.preferredOrientation}
              onErrors={onErrors}
              onPortPicker={
                features.showPortPicker
                  ? (info) => setPortPicker(info)
                  : undefined
              }
              onAppPatched={onAppsRefresh ? () => onAppsRefresh() : undefined}
              createPreview={createPreviewBind}
              createPreviewVisible={previewCoversList}
              railActions={previewRail}
              overlays={underlayOverlays}
              onAttentionChange={setPreviewAttention}
            />
          ) : (
            <PreviewFrame
              files={isolatePreview ? {} : previewMap}
              entry={previewEntry || app.entry || 'index.html'}
              reloadToken={reloadToken}
              appId={app.id}
              visible={sessionActive || overlayPreview}
              occludedByHost={
                isolatePreview &&
                ((showCreateSheet && !previewCoversList) ||
                  Boolean(captureImage))
              }
              nativeIsolatePreview={isolatePreview}
              createPreviewVisible={previewCoversList}
              onErrors={onErrors}
              hostBridge={features.preview.hostBridge}
              hostHandlers={
                features.preview.hostBridge ? hostStubsRef.current : undefined
              }
              capabilityBridge={features.preview.capability && hostReady}
              shareBridge={features.preview.share}
              portsBridge={features.preview.ports}
              lanBridge={features.preview.lan}
              lightAppBridgeSource={
                features.preview.capability ? app : undefined
              }
              preferredOrientation={app.preferredOrientation}
              empty={emptyStarterPreview}
              overlayPreview={overlayPreview}
              createSheet={showCreateSheet}
              stage={previewStageNode ?? undefined}
              onAttentionChange={setPreviewAttention}
              onPortPicker={
                features.showPortPicker
                  ? (info) => setPortPicker(info)
                  : undefined
              }
              onAppPatched={onAppsRefresh ? () => onAppsRefresh() : undefined}
              railActions={previewRail}
              createPreview={createPreviewBind}
              nativeRain={nativeRain}
              onNativeRainExhausted={() => {
                setGhostBurstDone(true)
                setGhostHandoff(false)
              }}
              overlays={
                isolatePreview ? undefined : (
                  <>
                    {showCoverRain ? (
                      <CreateCodeRain
                        source={buildCodeRainSource({
                          draft,
                          messages: app.messages,
                          files: rainFiles,
                        })}
                        label={tr('studio.preview.codeRain.label')}
                        active={sessionActive}
                      />
                    ) : null}
                    {showGhostRain ? (
                      <CreateCodeRain
                        variant="ghost"
                        persist={busy}
                        active={sessionActive}
                        source={buildCodeRainSource({
                          draft: '',
                          messages: app.messages,
                        })}
                        onExhausted={() => {
                          setGhostBurstDone(true)
                          setGhostHandoff(false)
                        }}
                      />
                    ) : null}
                  </>
                )
              }
            />
          )}
        </div>
        {!showCreateSheet && overlayInspectComposer ? (
          <ParkedComposerPortal appId={app.id} active>
            <StudioComposer {...composerShared} />
          </ParkedComposerPortal>
        ) : null}

        {error && isUserQuotaSoftMessage(error) ? (
          <PointsGateNotice message={error} appId={app.id} />
        ) : null}
        {/*
          Notes, errors and hints float over the stage. They are out of flow, so
          showing or hiding one never resizes the app or the sheet beneath.
        */}
        <div
          className="studio-transient-layer"
          data-testid="studio-transient-layer"
        >
          {dismissBusyNote ? (
            <Notice compact>{dismissBusyNote}</Notice>
          ) : null}
          {createImWorking && rewardAdsOn ? (
            <Button
              variant="ghost"
              disabled={rewardAdBusy}
              onClick={() => void startRewardAd()}
            >
              {tr('studio.createQuota.watch')}
            </Button>
          ) : null}
          {createImWorking && rewardAdNote ? (
            <Notice compact>{rewardAdNote}</Notice>
          ) : null}
          {error && !isUserQuotaSoftMessage(error) ? (
            <Notice tone="error">
              <div className="notice__body">
                <p>{error}</p>
                {errorDetail ? (
                  <StudioErrorDetailFold
                    soft={error}
                    detail={errorDetail}
                    onSendOfficial={() =>
                      requestOpenAppReport({
                        app,
                        surface: 'studio',
                        draft: {
                          intent: 'trace',
                          message: error,
                          detail: errorDetail,
                        },
                      })
                    }
                  />
                ) : null}
              </div>
            </Notice>
          ) : null}

          {restoreNote && !showCreateSheet ? (
            <Notice compact onDismiss={() => setRestoreNote('')}>
              {restoreNote}
            </Notice>
          ) : null}

          {repairHint ? (
            <Notice
              tone="ok"
              onDismiss={() => setRepairHint('')}
              dismissLabel={tr('studio.tip.firstSuccessModify.dismiss')}
            >
              {repairHint}
            </Notice>
          ) : null}

          {pinHomeHint ? (
            <Notice
              tone="ok"
              onDismiss={() => setPinHomeHint('')}
              dismissLabel={tr('studio.run.dismissHint')}
            >
              {pinHomeHint}
            </Notice>
          ) : null}
        </div>

        <StudioPortPicker
          portPicker={portPicker}
          features={features}
          app={app}
          setPortPicker={setPortPicker}
          setError={setError}
        />
    </>
  )
}
