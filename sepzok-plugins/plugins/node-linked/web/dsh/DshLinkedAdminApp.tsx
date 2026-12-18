import { useState } from 'react'
import { LinkedHomePanel } from '../components/LinkedHomePanel'
import {
  MineClaimHostBridge,
  PairOfferHostBridge,
} from '../../../../src/lib/hostNodeSurfaces.ts'
import { HostedPairOfferHostBridge } from '../../../../src/components/HostedPairOfferHostBridge'

/**
 * DSH Sepzok「互联」右栏：别人互联（LinkedHomePanel）。
 * 本人设备名单在设置里，不挂在互联环境下（本人融合 ≠ 互联别人）。
 * 无原生 replica 桥时 LinkedHomePanel 走 DSH 专用空态。
 * Host-wide pair / claim / hosted confirm bridges mount only here (not
 * on the linked rail iframe) so a phone scan shows one verification code.
 */
export function DshLinkedAdminApp() {
  const [toast, setToast] = useState('')
  const [error, setError] = useState('')

  return (
    <div
      className="page apps-page dsh-linked-admin"
      data-testid="dsh-linked-admin-root"
      style={{
        position: 'fixed',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        overflow: 'auto',
        background: 'var(--color-bg, #f6f7f9)',
      }}
    >
      <MineClaimHostBridge
        onMessage={(msg) => {
          setError('')
          setToast(msg)
        }}
        onError={(msg) => {
          setToast('')
          setError(msg)
        }}
      />
      <PairOfferHostBridge
        onMessage={(msg) => {
          setError('')
          setToast(msg)
        }}
        onError={(msg) => {
          setToast('')
          setError(msg)
        }}
      />
      <HostedPairOfferHostBridge
        onMessage={(msg) => {
          setError('')
          setToast(msg)
        }}
        onError={(msg) => {
          setToast('')
          setError(msg)
        }}
      />
      {toast ? (
        <p
          className="field-hint"
          data-testid="dsh-linked-admin-toast"
          style={{ margin: '8px 12px 0' }}
        >
          {toast}
        </p>
      ) : null}
      {error ? (
        <p
          className="field-hint"
          style={{ color: '#b42318', margin: '8px 12px 0' }}
          data-testid="dsh-linked-admin-error"
        >
          {error}
        </p>
      ) : null}
      <LinkedHomePanel
        onMessage={(msg) => {
          setError('')
          setToast(msg)
        }}
        onError={(msg) => {
          setToast('')
          setError(msg)
        }}
      />
    </div>
  )
}
