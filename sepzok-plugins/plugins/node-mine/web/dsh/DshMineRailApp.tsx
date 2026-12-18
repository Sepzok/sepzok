import { useState } from 'react'
import { MinePeersHomeStrip } from '../components/MinePeersHomeStrip'
import { peerEnvIdFromOrigin } from '../../../../src/lib/meshBridge.ts'

/**
 * DSH 「我的」左栏：本人其它随造节点（peer），与桌面同级。
 * 云端库不再占首页第三档；活目录/进程改在设置「云端环境」。
 */
export function DshMineRailApp() {
  const [selectedOrigin, setSelectedOrigin] = useState('')
  const envId = selectedOrigin ? peerEnvIdFromOrigin(selectedOrigin) : 'local'
  return (
    <div
      className="page apps-page"
      data-testid="dsh-mine-rail-root"
      data-env-id={envId}
      style={{
        position: 'fixed',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        overflow: 'auto',
        background: 'var(--color-bg, #f6f7f9)',
        padding: '12px 16px',
      }}
    >
      <MinePeersHomeStrip
        selectedOrigin={selectedOrigin}
        onOpenPeer={(_id, device) => {
          const origin = String(device.origin || '')
            .trim()
            .replace(/\/+$/, '')
          if (!origin) return
          setSelectedOrigin((prev) => (prev === origin ? '' : origin))
        }}
      />
    </div>
  )
}
