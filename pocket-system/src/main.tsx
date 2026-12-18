import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { applyE2eBootFromQuery } from './lib/e2eBoot.ts'
import { BootErrorBoundary } from './components/BootErrorBoundary'
import { mountHostRetry } from './components/HostRetryScreen'
import { installHostBackGate } from './lib/hostBackGate'
import { abandonFailedLastSession } from './lib/lastSession'
import { installA2hsPromptListener, markNativeShell } from './lib/a2hs'
import { initLocale, syncNativeLocale } from './lib/i18n'
import {
  installHostNetworkAudit,
  isNetworkBlocked,
  setNetworkBlocked,
} from './lib/networkAudit/index.ts'
import { LocaleProvider } from './lib/i18n/react'
import { currentHostedBridge } from './lib/hostedBridge.ts'
import { readHostNodeSurface } from './lib/hostNodeSurfaces.ts'
import { currentLinkedBridge } from './lib/linkedBridge.ts'
import {
  installHostAppearanceRuntime,
  subscribeHostAppearance,
} from './lib/hostAppearance'
import { installHostUiMotionRuntime } from './lib/hostUiMotion'
import { installLauncherIconLookRuntime } from './lib/hostLauncherIconLook'
import {
  applyHostWallpaperLayer,
  hasHostWallpaper,
  installHostWallpaperRuntime,
} from './lib/hostWallpaper'
import { applyHostBackdropPaintFromCache } from './lib/hostBackdropPaint.ts'
import { refreshHostWebViewCompat } from './lib/hostWebViewCompat.ts'
import { applyActiveThemeForScheme } from './lib/themes'
import { installSkinRuntime } from './lib/skin'
import { resolveActiveSkinId } from './lib/capability/appearanceSurface.ts'
import { installHostPermissionGlobals } from './lib/hostPermissions'
import { installVisualViewport } from './lib/viewport'
import { waitForHostBridgeToken } from './lib/durableStore/nativeRpc.ts'
import { installHostMainThreadWatch, measureHostMainTask } from './lib/diagnostics/hostMainThread'
import {
  measureHostLoad,
  measureHostLoadAsync,
  noteHostLoad,
} from './lib/diagnostics/hostLoadTrace.ts'
import { installHostPagePerfWatch } from './lib/diagnostics/hostPagePerf'
import { isStudioToolHostBoot } from './lib/studio/toolHostBoot.ts'
import {
  isDshDesktopDesktopBoot,
  isDshDesktopHomeBoot,
  isDshDesktopLinkedAdminBoot,
  isDshDesktopLinkedRailBoot,
  isDshDesktopMineAdminBoot,
  isDshDesktopMineRailBoot,
  isDshSaasLabBoot,
  readDshDesktopRunAppId,
  readDshDesktopStudioAppId,
} from './lib/dshDesktopBoot.ts'
import './index.css'

function installHostUnits(
  units: readonly {
    plugin: { provides: readonly string[] }
    registration: { install?: () => void }
  }[],
  capabilities: readonly string[],
): void {
  for (const capability of capabilities) {
    units
      .find((row) => row.plugin.provides.includes(capability))
      ?.registration.install?.()
  }
}

markNativeShell()
installHostMainThreadWatch()
installHostPagePerfWatch()
installHostBackGate()
noteHostLoad('js_start')

measureHostLoad('e2e_boot', () => applyE2eBootFromQuery())
const bootLocale = measureHostLoad('locale', () => initLocale())
try {
  syncNativeLocale(bootLocale)
} catch {
  // Host bridge token may be absent on first paint / desktop.
}
installHostNetworkAudit()

registerSW({ immediate: false })
installA2hsPromptListener()
installSkinRuntime(resolveActiveSkinId)
installHostAppearanceRuntime()
installHostUiMotionRuntime()
installLauncherIconLookRuntime()
if (!hasHostWallpaper()) applyHostWallpaperLayer(null)
applyHostBackdropPaintFromCache()
refreshHostWebViewCompat()
void installHostWallpaperRuntime()
subscribeHostAppearance(() => {
  void applyActiveThemeForScheme()
})
installVisualViewport()
installHostPermissionGlobals()
void import('./lib/cloud/prefs.ts')
  .then((m) => m.installApplyNativeSession())
  .catch(() => {
    /* session write-back must not block boot */
  })

async function bootHost(): Promise<void> {
  const root = document.getElementById('root')
  if (!root) return
  try {
    await measureHostLoadAsync('bridge_wait', () =>
      measureHostMainTask('bridge_wait', () => waitForHostBridgeToken(), 'bridge'),
    )
  } catch {
    abandonFailedLastSession()
    mountHostRetry(root, () => {
      void bootHost()
    })
    return
  }
  try {
    const { reportSessionBootDebug } = await import('./lib/cloud/loginDebug.ts')
    reportSessionBootDebug()
  } catch {
    /* session debug must not block boot */
  }
  setNetworkBlocked(isNetworkBlocked())
  try {
    root.replaceChildren()
    const dshHome = isDshDesktopHomeBoot()
    const dshDesktop = isDshDesktopDesktopBoot()
    const dshMineRail = isDshDesktopMineRailBoot()
    const dshMineAdmin = isDshDesktopMineAdminBoot()
    const dshLinkedRail = isDshDesktopLinkedRailBoot()
    const dshLinkedAdmin = isDshDesktopLinkedAdminBoot()
    const dshSaasLab = isDshSaasLabBoot()
    const dshStudioId = readDshDesktopStudioAppId()
    const dshRunId = readDshDesktopRunAppId()
    measureHostLoad('create_root', () => {
      if (dshSaasLab) {
        void import('./lib/capability/hostPlugins.assembled.ts')
          .then(({ HOST_PLUGIN_UNITS }) => {
            installHostUnits(HOST_PLUGIN_UNITS, ['node.hosted', 'node.mine'])
            const Lab = currentHostedBridge()?.DshSaasLabApp
            if (!Lab) return
            createRoot(root).render(
              <StrictMode>
                <LocaleProvider>
                  <BootErrorBoundary fill>
                    <Lab />
                  </BootErrorBoundary>
                </LocaleProvider>
              </StrictMode>,
            )
          })
          .catch(() => {
            abandonFailedLastSession()
            mountHostRetry(root, () => {
              void bootHost()
            })
          })
        return
      }
      if (dshHome) {
        void import('./dsh/DshHomeApp.tsx')
          .then(({ DshHomeApp }) => {
            createRoot(root).render(
              <StrictMode>
                <LocaleProvider>
                  <BootErrorBoundary fill>
                    <DshHomeApp />
                  </BootErrorBoundary>
                </LocaleProvider>
              </StrictMode>,
            )
          })
          .catch(() => {
            abandonFailedLastSession()
            mountHostRetry(root, () => {
              void bootHost()
            })
          })
        return
      }
      if (dshDesktop) {
        void import('./dsh/DshDesktopApp.tsx')
          .then(({ DshDesktopApp }) => {
            createRoot(root).render(
              <StrictMode>
                <LocaleProvider>
                  <BootErrorBoundary fill>
                    <DshDesktopApp />
                  </BootErrorBoundary>
                </LocaleProvider>
              </StrictMode>,
            )
          })
          .catch(() => {
            abandonFailedLastSession()
            mountHostRetry(root, () => {
              void bootHost()
            })
          })
        return
      }
      if (dshMineRail || dshMineAdmin) {
        void import('./lib/capability/hostPlugins.assembled.ts')
          .then(({ HOST_PLUGIN_UNITS }) => {
            installHostUnits(HOST_PLUGIN_UNITS, ['node.mine'])
            const MineApp = dshMineRail
              ? readHostNodeSurface('DshMineRailApp')
              : readHostNodeSurface('DshMineAdminApp')
            if (!MineApp) throw new Error('node.mine unavailable')
            createRoot(root).render(
              <StrictMode>
                <LocaleProvider>
                  <BootErrorBoundary fill>
                    <MineApp />
                  </BootErrorBoundary>
                </LocaleProvider>
              </StrictMode>,
            )
          })
          .catch(() => {
            abandonFailedLastSession()
            mountHostRetry(root, () => {
              void bootHost()
            })
          })
        return
      }
      if (dshLinkedRail || dshLinkedAdmin) {
        void import('./lib/capability/hostPlugins.assembled.ts')
          .then(({ HOST_PLUGIN_UNITS }) => {
            installHostUnits(HOST_PLUGIN_UNITS, [
              'node.linked',
              'node.mine',
              'node.nearby',
            ])
            const bridge = currentLinkedBridge()
            const LinkedApp = dshLinkedRail
              ? bridge?.DshLinkedRailApp
              : bridge?.DshLinkedAdminApp
            if (!LinkedApp) throw new Error('node.linked unavailable')
            createRoot(root).render(
              <StrictMode>
                <LocaleProvider>
                  <BootErrorBoundary fill>
                    <LinkedApp />
                  </BootErrorBoundary>
                </LocaleProvider>
              </StrictMode>,
            )
          })
          .catch(() => {
            abandonFailedLastSession()
            mountHostRetry(root, () => {
              void bootHost()
            })
          })
        return
      }
      if (dshStudioId) {
        void import('./dsh/DshStudioApp.tsx')
          .then(({ DshStudioApp }) => {
            createRoot(root).render(
              <StrictMode>
                <LocaleProvider>
                  <BootErrorBoundary fill>
                    <DshStudioApp appId={dshStudioId} />
                  </BootErrorBoundary>
                </LocaleProvider>
              </StrictMode>,
            )
          })
          .catch(() => {
            abandonFailedLastSession()
            mountHostRetry(root, () => {
              void bootHost()
            })
          })
        return
      }
      if (dshRunId) {
        void import('./dsh/DshRunApp.tsx')
          .then(({ DshRunApp }) => {
            createRoot(root).render(
              <StrictMode>
                <LocaleProvider>
                  <BootErrorBoundary fill>
                    <DshRunApp appId={dshRunId} />
                  </BootErrorBoundary>
                </LocaleProvider>
              </StrictMode>,
            )
          })
          .catch(() => {
            abandonFailedLastSession()
            mountHostRetry(root, () => {
              void bootHost()
            })
          })
        return
      }
      createRoot(root).render(
        <StrictMode>
          <LocaleProvider>
            <BootErrorBoundary fill>
              <App />
            </BootErrorBoundary>
          </LocaleProvider>
        </StrictMode>,
      )
    })
  } catch {
    abandonFailedLastSession()
    mountHostRetry(root, () => {
      void bootHost()
    })
  }
}

if (isStudioToolHostBoot()) {
  /* Leftover query from old APKs — do not mount a second Studio isolate. */
} else {
  void bootHost()
}
