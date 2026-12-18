import { memo, useSyncExternalStore } from "react";
import { AppIconBadge } from "../../../components/AppIconBadge.tsx";
import { SurfaceMark } from "../../../components/SurfaceMark.tsx";
import {
  PreviewFrame,
  type PreviewCreateBind,
} from "../../../components/PreviewFrame.tsx";
import type { PreviewRailActions } from "../../../components/PreviewFloatWindow.tsx";
import {
  getCreatePreviewPageOpen,
  subscribeCreatePreviewPageOpen,
} from "../../../lib/studio/previewFloat.ts";
import {
  createRunUnderlayContainerKey,
  createRunUnderlayInert,
  createRunUnderlayPeekFrozen,
  isCreateRunUnderlayReady,
} from "../../../lib/studio/createUnderlayRun.ts";
import type {
  AppFileMap,
  PocketApp,
  RuntimeErrorPayload,
} from "../../../types.ts";
import type { ReactNode } from "react";

export type StudioCreateUnderlayRunProps = {
  app: PocketApp;
  files: AppFileMap;
  /** Live preview entry while the agent streams writes (falls back to app.entry). */
  entry?: string;
  reloadToken: number;
  previewUsableLatch: boolean;
  showCreateSheet: boolean;
  previewStack: string;
  hostReady: boolean;
  capabilityPreview: boolean;
  shareBridge: boolean;
  portsBridge: boolean;
  lanBridge: boolean;
  onErrors: (errors: RuntimeErrorPayload[]) => void;
  onPortPicker?: Parameters<typeof PreviewFrame>[0]["onPortPicker"];
  onAppPatched?: (appId: string) => void;
  preferredOrientation?: PocketApp["preferredOrientation"];
  createPreview?: PreviewCreateBind;
  createPreviewVisible?: boolean;
  railActions?: PreviewRailActions;
  overlays?: ReactNode;
  onAttentionChange?: Parameters<typeof PreviewFrame>[0]["onAttentionChange"];
};

function propsEqual(
  prev: StudioCreateUnderlayRunProps,
  next: StudioCreateUnderlayRunProps,
): boolean {
  if (prev.app.id !== next.app.id) return false;
  if (prev.app.entry !== next.app.entry) return false;
  if (prev.app.name !== next.app.name) return false;
  if (prev.files !== next.files) return false;
  if (prev.entry !== next.entry) return false;
  if (prev.reloadToken !== next.reloadToken) return false;
  if (prev.previewUsableLatch !== next.previewUsableLatch) return false;
  if (prev.showCreateSheet !== next.showCreateSheet) return false;
  if (prev.previewStack !== next.previewStack) return false;
  if (prev.hostReady !== next.hostReady) return false;
  if (prev.capabilityPreview !== next.capabilityPreview) return false;
  if (prev.shareBridge !== next.shareBridge) return false;
  if (prev.portsBridge !== next.portsBridge) return false;
  if (prev.lanBridge !== next.lanBridge) return false;
  if (prev.preferredOrientation !== next.preferredOrientation) return false;
  if (prev.createPreview !== next.createPreview) return false;
  if (prev.createPreviewVisible !== next.createPreviewVisible) return false;
  if (prev.railActions !== next.railActions) return false;
  if (prev.overlays !== next.overlays) return false;
  if (prev.onErrors !== next.onErrors) return false;
  if (prev.onPortPicker !== next.onPortPicker) return false;
  if (prev.onAppPatched !== next.onAppPatched) return false;
  if (prev.onAttentionChange !== next.onAttentionChange) return false;
  return true;
}

export const StudioCreateUnderlayRun = memo(function StudioCreateUnderlayRun({
  app,
  files,
  entry,
  reloadToken,
  previewUsableLatch,
  showCreateSheet,
  previewStack,
  hostReady,
  capabilityPreview,
  shareBridge,
  portsBridge,
  lanBridge,
  onErrors,
  onPortPicker,
  onAppPatched,
  preferredOrientation,
  createPreview,
  createPreviewVisible,
  railActions,
  overlays,
  onAttentionChange,
}: StudioCreateUnderlayRunProps) {
  const runReady = isCreateRunUnderlayReady({
    files,
    previewUsableLatch,
  });
  const peekFrozen = createRunUnderlayPeekFrozen({
    showCreateSheet,
    previewStack,
  });
  const inert = createRunUnderlayInert({ showCreateSheet, previewStack });
  const previewPageOpen = useSyncExternalStore(
    subscribeCreatePreviewPageOpen,
    getCreatePreviewPageOpen,
    () => false,
  );
  // On the preview page the device frame lives in the sheet; otherwise the
  // scene fills the base layer under the scrim.
  const sceneInSheet = previewPageOpen && previewStack !== "fullscreen";

  return (
    <div
      className="studio-create-underlay"
      data-testid="studio-create-underlay"
      data-app-id={app.id}
      data-run-ready={runReady ? "1" : "0"}
      data-peek-frozen={peekFrozen ? "1" : "0"}
      data-scene={sceneInSheet ? "sheet" : "base"}
      inert={inert ? true : undefined}
      aria-hidden={inert ? true : undefined}
    >
      <div
        className="studio-create-underlay__host"
        key={createRunUnderlayContainerKey(app.id)}
      >
        {!runReady || sceneInSheet ? (
          <div
            className="studio-create-skeleton"
            data-testid="studio-create-skeleton"
          >
            <div className="studio-create-skeleton__identity">
              {app.icon ? (
                <AppIconBadge
                  icon={app.icon}
                  size={64}
                  className="studio-create-skeleton__icon"
                />
              ) : (
                <span className="studio-create-skeleton__tile" aria-hidden />
              )}
              <p className="studio-create-skeleton__name">{app.name}</p>
            </div>
            <div className="studio-create-skeleton__lines" aria-hidden>
              <span />
              <span />
              <span />
            </div>
          </div>
        ) : null}
        {runReady && !sceneInSheet ? (
          <SurfaceMark kind="official" />
        ) : null}
        {runReady ? (
          <PreviewFrame
            files={runReady ? files : {}}
            entry={entry || app.entry || "index.html"}
            reloadToken={reloadToken}
            appId={app.id}
            visible
            empty={!runReady}
            createSheet
            inlineScene={!sceneInSheet}
            storageMode="live"
            runnerBridgeActive={!peekFrozen}
            runnerSuppressed={!runReady}
            hostWritesFrozen={peekFrozen}
            capabilityBridge={capabilityPreview && hostReady}
            shareBridge={shareBridge}
            portsBridge={portsBridge}
            lanBridge={lanBridge}
            lightAppBridgeSource={runReady ? app : undefined}
            preferredOrientation={preferredOrientation}
            onErrors={onErrors}
            onPortPicker={onPortPicker}
            onAppPatched={onAppPatched}
            createPreview={createPreview}
            createPreviewVisible={createPreviewVisible}
            railActions={railActions}
            overlays={overlays}
            onAttentionChange={onAttentionChange}
          />
        ) : null}
      </div>
    </div>
  );
}, propsEqual);
