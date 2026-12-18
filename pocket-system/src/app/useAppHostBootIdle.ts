import { useEffect } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { startHostPluginRuntime } from '../lib/capability/index.ts'
import { bindDesktopOnDeviceHost } from '../lib/ondevice/desktopHost.ts'
import { bindDesktopPackApkHost } from '../lib/player/desktopPackHost.ts'
import {
  bindHostProbeOpenStudioEdit,
  bindHostProbeOpenChatsSurface,
  bindHostProbeOpenVoiceChat,
  bindHostProbeRefreshApps,
  installHostProbe,
} from '../lib/hostProbe.ts'
import { installDevTestAuthBridge } from '../lib/devTestAuth.ts'
import { installHostUiPointerLane } from '../lib/hostUiLane.ts'
import {
  measureHostLoad,
  measureHostLoadAsync,
} from '../lib/diagnostics/hostLoadTrace.ts'
import {
  ingestNativeCrashLogs,
  persistJsCrash,
} from '../lib/diagnostics/nativeCrash'
import { ensureHostBackdropPaintProbed } from '../lib/hostBackdropPaint.ts'
import { refreshHostWebViewCompat } from '../lib/hostWebViewCompat.ts'
import { seedExperiencePacksOnce } from '../lib/experiencePacks/seed.ts'
import { getApp } from '../lib/db'
import { markOnboardingDone } from '../lib/settings'
import { setGatewayConfirmHandler } from '../lib/gateway/agent'
import { requestUserConfirm } from '../components/GatewayConfirmHost'
import {
  whenBootIdle,
  whenDockInteractive,
  markHostListsReady,
  finishHostListsSecond,
} from '../lib/hostDockFirst.ts'
import { readHomeSnapshot } from '../lib/homeSnapshot.ts'
import { runWhenHostIdle } from '../lib/hostUiLane.ts'
import { sweepOrphanTaskKeepAlive } from '../lib/taskKeepAlive'
import { restoreAllReminders } from '../lib/reminders'
import { restoreAllAlerts } from '../lib/alerts'
import { hydrateUserSkins } from '../lib/userSkins'
import { retireLegacyHomeAndSceneApps } from '../lib/retireLegacyChrome'
import { activateSkin } from '../lib/activateSkin'
import { resolveActiveSkinId } from '../lib/capability/appearanceSurface.ts'
import { isUserSkinId } from '../lib/skin'
import { runHostDataUpgrades } from '../lib/hostDataUpgrades'
import type { AppView, PocketApp } from '../types'
import { startCreateReplayFromQuery } from '../lib/studio/createReplayFromQuery.ts'

export function useAppHostBootIdle(opts: {
  view: AppView
  refreshApps: (opts?: { urgent?: boolean }) => Promise<void>
  openStudio: (
    app: PocketApp,
    opts?: { intent?: 'edit'; openChat?: boolean },
  ) => void
  openChatsList: () => void
  openVoiceChat: () => void
  setHomeReload: Dispatch<SetStateAction<number>>
}) {
  const {
    view,
    refreshApps,
    openStudio,
    openChatsList,
    openVoiceChat,
    setHomeReload,
  } = opts


  useEffect(() => {
    whenBootIdle(() => {
      measureHostLoad('plugin_runtime', () => startHostPluginRuntime())
    }, 'plugin_runtime')
  }, [])
  useEffect(() => {
    whenBootIdle(() => {
      void ensureHostBackdropPaintProbed()
        .then(() => {
          refreshHostWebViewCompat()
        })
        .catch(() => {
          /* probe is best-effort; default flat stays until next boot */
          refreshHostWebViewCompat()
        })
    }, 'backdrop_paint')
  }, [])
  useEffect(() => {
    whenBootIdle(() => {
      void seedExperiencePacksOnce().catch(() => {
        /* seed is best-effort; next idle can retry until marker set */
      })
    }, 'experience_packs')
  }, [])
  useEffect(() => {
    whenBootIdle(() => {
      startCreateReplayFromQuery()
    }, 'create_replay')
  }, [])
  useEffect(() => bindDesktopOnDeviceHost(), [])
  useEffect(() => bindDesktopPackApkHost(), [])
  useEffect(() => {
    let uninstallProbe = () => {}
    let uninstallDevSession = () => {}
    whenBootIdle(() => {
      uninstallProbe = installHostProbe()
      uninstallDevSession = installDevTestAuthBridge()
    }, 'host_probe')
    return () => {
      uninstallDevSession()
      uninstallProbe()
    }
  }, [])
  useEffect(() => {
    bindHostProbeOpenStudioEdit(async (appId) => {
      const app = await getApp(appId)
      if (!app) return { ok: false, error: 'app_not_found' }
      openStudio(app, { intent: 'edit', openChat: false })
      return { ok: true }
    })
    return () => bindHostProbeOpenStudioEdit(null)
  }, [openStudio])
  useEffect(() => {
    bindHostProbeRefreshApps(async () => {
      await refreshApps({ urgent: true })
    })
    return () => bindHostProbeRefreshApps(null)
  }, [refreshApps])
  useEffect(() => {
    bindHostProbeOpenChatsSurface(() => {
      markOnboardingDone()
      openChatsList()
    })
    return () => bindHostProbeOpenChatsSurface(null)
  }, [openChatsList])
  useEffect(() => {
    bindHostProbeOpenVoiceChat(() => {
      markOnboardingDone()
      openVoiceChat()
    })
    return () => bindHostProbeOpenVoiceChat(null)
  }, [openVoiceChat])
  useEffect(() => installHostUiPointerLane(), [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      runWhenHostIdle(() => {
        measureHostLoad('ingest_crash', () => {
          ingestNativeCrashLogs()
        })
      }, 'ingest_crash')
    }, 15_000)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    const onErr = (event: ErrorEvent) => {
      persistJsCrash(
        'js_uncaught',
        event.message || 'window.error',
        event.error instanceof Error ? event.error.stack : undefined,
      )
    }
    const onRej = (event: PromiseRejectionEvent) => {
      const reason = event.reason
      persistJsCrash(
        'js_unhandledrejection',
        reason instanceof Error ? reason.message : String(reason || 'unhandledrejection'),
        reason instanceof Error ? reason.stack : undefined,
      )
    }
    window.addEventListener('error', onErr)
    window.addEventListener('unhandledrejection', onRej)
    return () => {
      window.removeEventListener('error', onErr)
      window.removeEventListener('unhandledrejection', onRej)
    }
  }, [])

  useEffect(() => {
    whenDockInteractive(() => {
      void (async () => {
        // Snapshot already seeded React state: unlock lists_ready without a cold listApps.
        const snapLen = readHomeSnapshot().length
        if (snapLen > 0) {
          markHostListsReady()
          whenBootIdle(() => {
            // Let other short level-3 tasks clear before a full catalog reconcile.
            window.setTimeout(() => {
              void refreshApps()
            }, 3000)
          }, 'lists_reconcile')
          return
        }
        try {
          await refreshApps({ urgent: true })
        } finally {
          finishHostListsSecond()
        }
      })()
    }, 'lists_second')
  }, [refreshApps])

  useEffect(() => {
    if (view !== 'studio') return
    runWhenHostIdle(() => {
      measureHostLoad('sweep_keepalive', () => sweepOrphanTaskKeepAlive())
    }, 'sweep_keepalive')
  }, [view])

  useEffect(() => {
    whenBootIdle(() => {
      void measureHostLoadAsync('restore_reminders', async () => {
        await restoreAllReminders()
        whenBootIdle(() => {
          void measureHostLoadAsync('restore_alerts', async () => {
            await new Promise<void>((resolve) => {
              if (typeof requestAnimationFrame === 'function') {
                requestAnimationFrame(() => resolve())
                return
              }
              setTimeout(resolve, 0)
            })
            await restoreAllAlerts()
          })
        }, 'restore_alerts')
      })
    }, 'restore_reminders')
  }, [])

  useEffect(() => {
    setGatewayConfirmHandler(async (payload) => requestUserConfirm(payload))
    return () => setGatewayConfirmHandler(null)
  }, [])

  useEffect(() => {
    let stop = false
    const kick = () => {
      whenBootIdle(() => {
        if (stop) return
        void (async () => {
          const { durableTreeIfReady } = await import('../lib/durableStore/runtime')
          const tree = await durableTreeIfReady(true)
          if (!tree || stop) return
          const more = await tree.runChatSegmentIdle()
          if (more && !stop) kick()
        })()
      }, 'chat_segment_migrate')
    }
    kick()
    return () => {
      stop = true
    }
  }, [])

  useEffect(() => {
    let catalogDirty = false
    const queueIdle = (name: string, run: () => Promise<void>) => {
      whenBootIdle(() => {
        void run()
      }, name)
    }
    queueIdle('hydrate_skins', async () => {
      await measureHostLoadAsync('hydrate_skins', () => hydrateUserSkins())
      queueIdle('retire_legacy', async () => {
        const removed = await measureHostLoadAsync('retire_legacy', () =>
          retireLegacyHomeAndSceneApps(),
        )
        if ((removed?.length ?? 0) > 0) catalogDirty = true
        queueIdle('activate_skin', async () => {
          const skinId = resolveActiveSkinId()
          if (isUserSkinId(skinId)) {
            try {
              await measureHostLoadAsync('activate_skin', () =>
                activateSkin(skinId),
              )
              catalogDirty = true
              setHomeReload((n) => n + 1)
            } catch {
              /* keep default theme if user theme is broken */
            }
          }
          queueIdle('host_data_upgrades', async () => {
            const upgrade = await measureHostLoadAsync(
              'host_data_upgrades',
              () => runHostDataUpgrades(),
            )
            if (upgrade?.dirty) catalogDirty = true
            if (catalogDirty) await refreshApps()
          })
        })
      })
    })
  }, [refreshApps, setHomeReload])
}
