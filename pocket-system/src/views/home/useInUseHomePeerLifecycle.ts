import { useEffect, type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import type { HomeNodeSnapController } from '../../lib/home/homeNodeSnapScroll.ts'
import { bindHomeNodeSnapScroller } from '../../lib/home/homeNodeSnapScroll.ts'
import {
  connectReplicaPeer,
  fetchReplicaStatus,
  isOpenAppReplicaAvailable,
  probeReplicaPeerDetailed,
  setMinePeerOrigin as setNativeMinePeerOrigin,
  yieldToUi,
} from '../../lib/replicaBridge.ts'
import {
  listMineHomePeerDevices,
  mineHomePeerOrigin,
  recoverMinePeerLinks,
  registerMineSyncNativeHints,
  scheduleSyncMinePeers,
  subscribeMineDevices,
  syncCloudCapMineDevices,
  type MineDevice,
} from '../../lib/mineBridge.ts'

export function useInUseHomePeerLifecycle(opts: {
  paneActive: boolean
  homeScope: string
  minePeers: MineDevice[]
  setMinePeers: Dispatch<SetStateAction<MineDevice[]>>
  pairedDevices: Array<{ origin: string; label: string }>
  pairedDevicesRef: MutableRefObject<Array<{ origin: string; label: string }>>
  minePeersRef: MutableRefObject<MineDevice[]>
  mineNodesRef: MutableRefObject<HTMLDivElement | null>
  linkedNodesRef: MutableRefObject<HTMLDivElement | null>
  mineSnapRef: MutableRefObject<HomeNodeSnapController | null>
  linkedSnapRef: MutableRefObject<HomeNodeSnapController | null>
  pendingMineScrollRef: MutableRefObject<number | null>
  pendingLinkedScrollRef: MutableRefObject<number | null>
  setSelectedMinePeerOrigin: Dispatch<SetStateAction<string>>
  setLinkedPeerOrigin: Dispatch<SetStateAction<string>>
  minePeerOrigin: string
  setOfflineOrigins: Dispatch<SetStateAction<Set<string>>>
  setLocalReplicaOrigin: Dispatch<SetStateAction<string>>
}) {
  const {
    paneActive,
    homeScope,
    minePeers,
    setMinePeers,
    pairedDevices,
    pairedDevicesRef,
    minePeersRef,
    mineNodesRef,
    linkedNodesRef,
    mineSnapRef,
    linkedSnapRef,
    pendingMineScrollRef,
    pendingLinkedScrollRef,
    setSelectedMinePeerOrigin,
    setLinkedPeerOrigin,
    minePeerOrigin,
    setOfflineOrigins,
    setLocalReplicaOrigin,
  } = opts

  useEffect(() => {
    if (homeScope === 'linked' || minePeers.length === 0) {
      mineSnapRef.current?.destroy()
      mineSnapRef.current = null
      return
    }
    const el = mineNodesRef.current
    if (!el) return
    const ctl = bindHomeNodeSnapScroller(el, {
      getPageCount: () => minePeersRef.current.length + 1,
      onIndex: (index) => {
        const peer = minePeersRef.current[index - 1]
        const origin = peer ? mineHomePeerOrigin(peer) : ''
        setSelectedMinePeerOrigin((prev) => (prev === origin ? prev : origin))
      },
    })
    mineSnapRef.current = ctl
    const pending = pendingMineScrollRef.current
    if (pending != null) {
      pendingMineScrollRef.current = null
      ctl.scrollToIndex(pending, { instant: true })
    }
    return () => {
      ctl.destroy()
      if (mineSnapRef.current === ctl) mineSnapRef.current = null
    }
  }, [
    homeScope,
    minePeers.length,
    linkedNodesRef,
    mineNodesRef,
    minePeersRef,
    mineSnapRef,
    pendingMineScrollRef,
    setSelectedMinePeerOrigin,
  ])

  useEffect(() => {
    if (homeScope !== 'linked' || pairedDevices.length === 0) {
      linkedSnapRef.current?.destroy()
      linkedSnapRef.current = null
      return
    }
    const el = linkedNodesRef.current
    if (!el) return
    const ctl = bindHomeNodeSnapScroller(el, {
      getPageCount: () => pairedDevicesRef.current.length,
      onIndex: (index) => {
        const origin = pairedDevicesRef.current[index]?.origin || ''
        setLinkedPeerOrigin((prev) => (prev === origin ? prev : origin))
      },
    })
    linkedSnapRef.current = ctl
    const pending = pendingLinkedScrollRef.current
    if (pending != null) {
      pendingLinkedScrollRef.current = null
      ctl.scrollToIndex(pending, { instant: true })
    }
    return () => {
      ctl.destroy()
      if (linkedSnapRef.current === ctl) linkedSnapRef.current = null
    }
  }, [
    homeScope,
    pairedDevices.length,
    linkedNodesRef,
    linkedSnapRef,
    pairedDevicesRef,
    pendingLinkedScrollRef,
    setLinkedPeerOrigin,
  ])

  useEffect(() => {
    if (!paneActive) return
    // Live cloud-cap library is retired — purge any leftover mine-circle rows so
    // they do not keep a vertical swipe page.
    try {
      syncCloudCapMineDevices([])
    } catch {
      /* store unavailable */
    }
    setMinePeers(listMineHomePeerDevices())
    // Default-all apps never get an explicit scope write — still refresh native
    // mine_packages from mayExport so peer catalog / sync are not empty.
    void registerMineSyncNativeHints().catch(() => {
      /* mine circle unavailable */
    })
    try {
      if (isOpenAppReplicaAvailable()) {
        void fetchReplicaStatus()
          .then((st) => {
            setLocalReplicaOrigin(
              String(st.origin || '')
                .trim()
                .replace(/\/+$/, ''),
            )
          })
          .catch(() => {
            /* replica unavailable */
          })
      }
    } catch {
      /* replica unavailable */
    }
  }, [homeScope, paneActive, setLocalReplicaOrigin, setMinePeers])

  // Device menu reads the store live; vertical swipe pages must stay in sync
  // when 加入我的设备 / claim Allow writes the circle after home already mounted.
  useEffect(() => {
    if (!paneActive) return
    const refreshPeers = () => {
      setMinePeers(listMineHomePeerDevices())
    }
    refreshPeers()
    return subscribeMineDevices(refreshPeers)
  }, [paneActive, setMinePeers])

  useEffect(() => {
    if (!minePeerOrigin.startsWith('cloud:')) return
    setSelectedMinePeerOrigin('')
  }, [minePeerOrigin, setSelectedMinePeerOrigin])

  useEffect(() => {
    if (!paneActive) return
    const origins = new Set<string>()
    for (const device of pairedDevices) {
      const o = String(device.origin || '').trim()
      if (o) origins.add(o)
    }
    for (const device of minePeers) {
      const o = mineHomePeerOrigin(device)
      if (!o || o.startsWith('cloud:')) continue
      origins.add(o)
    }
    if (origins.size === 0) {
      setOfflineOrigins(new Set())
      return
    }
    if (!isOpenAppReplicaAvailable()) {
      setOfflineOrigins(new Set())
      return
    }
    let cancelled = false
    void (async () => {
      const next = new Set<string>()
      let remapped = false
      // One peer per turn + yield so Options / taps are not stuck behind LAN probes.
      for (const origin of origins) {
        if (cancelled) return
        await yieldToUi()
        if (cancelled) return
        try {
          const probed = await probeReplicaPeerDetailed(origin)
          if (
            probed.reachable &&
            probed.resolved &&
            probed.origin &&
            probed.origin !== origin
          ) {
            try {
              await setNativeMinePeerOrigin(origin, false)
              await setNativeMinePeerOrigin(probed.origin, true)
              remapped = true
            } catch {
              /* native may already have migrated */
            }
          }
          if (!probed.reachable) next.add(origin)
        } catch {
          next.add(origin)
        }
      }
      if (cancelled) return
      setOfflineOrigins(next)
      if (remapped) {
        try {
          scheduleSyncMinePeers()
        } catch {
          /* mine circle unavailable */
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [paneActive, pairedDevices, minePeers, setOfflineOrigins])

  // Mine peers: on home open / return to foreground, probe→connect without share-LAN UI.
  useEffect(() => {
    if (!paneActive) return
    let cancelled = false
    const runRecover = () => {
      if (!isOpenAppReplicaAvailable()) return
      const origins = minePeers
        .map((d) => mineHomePeerOrigin(d))
        .filter((o) => Boolean(o) && !o.startsWith('cloud:'))
      if (origins.length === 0) return
      void (async () => {
        const connected: string[] = []
        const remapped: Array<{ from: string; to: string }> = []
        // One peer per turn so Options / taps can run between sync bridge calls.
        for (const origin of origins) {
          if (cancelled) return
          await yieldToUi()
          if (cancelled) return
          let result: Awaited<ReturnType<typeof recoverMinePeerLinks>>
          try {
            result = await recoverMinePeerLinks({
              origins: [origin],
              probe: async (o) => {
                try {
                  // Cached by default — native refreshes in background.
                  return await probeReplicaPeerDetailed(o)
                } catch {
                  return false
                }
              },
              connect: async (o) => {
                await connectReplicaPeer(o)
              },
              onRemap: async (from, to) => {
                try {
                  await setNativeMinePeerOrigin(from, false)
                  await setNativeMinePeerOrigin(to, true)
                } catch {
                  /* native may already have migrated mine_origins */
                }
              },
            })
          } catch {
            continue
          }
          connected.push(...result.connected)
          remapped.push(...result.remapped)
        }
        if (cancelled) return
        if (connected.length === 0 && remapped.length === 0) return
        setOfflineOrigins((prev) => {
          const next = new Set(prev)
          for (const o of connected) next.delete(o)
          for (const { from, to } of remapped) {
            next.delete(from)
            next.delete(to)
          }
          return next
        })
        try {
          scheduleSyncMinePeers()
        } catch {
          /* mine circle unavailable */
        }
      })()
    }
    runRecover()
    const onVisibility = () => {
      if (document.visibilityState === 'visible') runRecover()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [paneActive, minePeers, setOfflineOrigins])

  useEffect(() => {
    if (homeScope !== 'linked') return
    if (pairedDevices.length === 0) {
      setLinkedPeerOrigin('')
      return
    }
    setLinkedPeerOrigin((prev) => {
      if (prev && pairedDevices.some((d) => d.origin === prev)) return prev
      return pairedDevices[0]?.origin || ''
    })
  }, [homeScope, pairedDevices, setLinkedPeerOrigin])
}