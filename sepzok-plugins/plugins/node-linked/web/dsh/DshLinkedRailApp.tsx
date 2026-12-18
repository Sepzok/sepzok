import { LinkedHomePanel } from '../components/LinkedHomePanel'

/**
 * DSH Sepzok「互联」左栏：互联应用 / 附近设备（宿主 iframe）。
 * Incoming pair / claim / hosted confirm mounts once on the linked admin
 * right tab — remounting here doubled the verification code on phone scan.
 */
export function DshLinkedRailApp() {
  return (
    <div
      className="page apps-page"
      data-testid="dsh-linked-rail-root"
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
      <LinkedHomePanel />
    </div>
  )
}
