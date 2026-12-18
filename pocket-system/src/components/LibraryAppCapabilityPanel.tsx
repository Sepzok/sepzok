import { useEffect, useMemo, useState } from 'react'
import type { PocketApp } from '../types'
import { computeLightAppBlockingReason } from '../lib/capability/lightAppBlocking.ts'
import { collectHostRuntimeInput, lastGatewayGrants, lastHostConnections } from '../lib/capability/input.ts'
import { computeDesiredHostPlugins } from '../lib/capability/reconcile.ts'
import { hostSpacesForRequestedCapabilities, lightAppPortSpace } from '../lib/capability/lightAppCapabilityMap.ts'
import { isGatewayPaired } from '../lib/gateway/client.ts'
import { getActiveSceneId } from '../lib/scene/activeScene.ts'
import { getScene } from '../lib/scene/sceneDb.ts'
import {
  computeSceneDesired,
  evaluateSceneWire,
  wiresForAppPackage,
} from '../lib/scene/sceneDesired.ts'
import { listApps } from '../lib/db'
import { declaredRequestedCapabilities } from '../lib/hostCapabilityDeclaration.ts'
import { useT } from '../lib/i18n/react'

interface Props {
  app: PocketApp
}

export function LibraryAppCapabilityPanel({ app }: Props) {
  const t = useT()
  const [sceneTick, setSceneTick] = useState(0)

  useEffect(() => {
    setSceneTick((n) => n + 1)
  }, [app.id])

  const summary = useMemo(() => {
    void sceneTick
    const input = collectHostRuntimeInput()
    const desired = computeDesiredHostPlugins(input)
    const gateway = isGatewayPaired()
      ? {
          connections: lastHostConnections() as import('../lib/gateway/types.ts').GatewayConnectionInfo[],
          grants: lastGatewayGrants(),
        }
      : null
    const blocking = computeLightAppBlockingReason(app, input, desired, gateway)
    const consume = declaredRequestedCapabilities(app)
    const hostSpaces = hostSpacesForRequestedCapabilities(consume)
    const provide =
      app.ports?.map((p) => ({
        id: p.id,
        direction: p.direction,
        space: lightAppPortSpace(app.id, p.id),
      })) ?? []
    return { blocking, consume, provide, hostSpaces, desired, gateway }
  }, [app, sceneTick])

  const [wired, setWired] = useState<
    Array<{ label: string; ready: boolean; detail?: string }>
  >([])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const sceneId = getActiveSceneId()
      if (!sceneId || !app.packageKey) {
        if (!cancelled) setWired([])
        return
      }
      const scene = await getScene(sceneId)
      if (!scene || cancelled) {
        if (!cancelled) setWired([])
        return
      }
      const apps = await listApps()
      const input = collectHostRuntimeInput()
      const gateway = isGatewayPaired()
        ? {
            connections: lastHostConnections() as import('../lib/gateway/types.ts').GatewayConnectionInfo[],
            grants: lastGatewayGrants(),
          }
        : null
      const wires = wiresForAppPackage(scene, app.packageKey)
      const rows = wires.map((wire) => {
        const status = evaluateSceneWire(wire, scene, apps, input, gateway)
        const label = `${wire.from.packageKey}.${wire.from.portId} → ${wire.to.packageKey}.${wire.to.portId}`
        return {
          label,
          ready: status.ready,
          detail: status.reason?.kind,
        }
      })
      if (!cancelled) setWired(rows)
      void computeSceneDesired(scene, apps, input, gateway)
    })()
    return () => {
      cancelled = true
    }
  }, [app.id, app.packageKey, sceneTick])

  // Opening details does not run the app. An idle app alone needs no warning.
  const blocking = summary.blocking?.kind === 'runtime_inactive' ? null : summary.blocking
  if (!summary.consume.length && !summary.provide.length && !wired.length && !blocking) {
    return null
  }

  return (
    <section className="library-app-capability-panel" aria-labelledby="app-cap-title">
      <h3 id="app-cap-title" className="library-app-detail-section-title">
        {t('library.detail.capabilities.title')}
      </h3>
      {blocking ? (
        <p className="library-app-cap-blocking">
          {blocking.kind === 'missing_grant'
            ? t('library.detail.capabilities.grant', { connection: blocking.connectionId })
            : blocking.kind === 'missing_host_plugin'
              ? t('library.detail.capabilities.unavailable', { feature: blocking.pluginId })
              : t('library.detail.capabilities.blocking')}
        </p>
      ) : null}
      {summary.consume.length ? (
        <div className="library-app-cap-block">
          <h4 className="library-app-cap-label">{t('library.detail.capabilities.consume')}</h4>
          <ul className="library-app-cap-list">
            {summary.consume.map((req, i) => (
              <li key={`c-${i}`}>
                {req.connectionId ?? req.provider ?? '?'} ·{' '}
                {(req.capabilities ?? []).join(', ')}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {summary.provide.length ? (
        <div className="library-app-cap-block">
          <h4 className="library-app-cap-label">{t('library.detail.capabilities.provide')}</h4>
          <ul className="library-app-cap-list">
            {summary.provide.map((p) => (
              <li key={p.id}>
                {p.id} ({p.direction}) · {p.space}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {wired.length ? (
        <div className="library-app-cap-block">
          <h4 className="library-app-cap-label">{t('library.detail.capabilities.wired')}</h4>
          <ul className="library-app-cap-list">
            {wired.map((w) => (
              <li key={w.label}>
                {w.label}
                {w.ready
                  ? ` · ${t('library.detail.capabilities.wireReady')}`
                  : w.detail
                    ? ` · ${t(`library.detail.capabilities.wire.${w.detail}`)}`
                    : ''}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  )
}
