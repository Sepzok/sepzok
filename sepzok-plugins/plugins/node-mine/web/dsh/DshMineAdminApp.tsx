import { useState } from 'react'
import { MineDevicesPanel } from '../components/MineDevicesPanel'
import { MineObjectsPanel } from '../components/MineObjectsPanel'
import { DshCloudGuideApp } from '../../../../src/dsh/DshCloudGuideApp.tsx'
import '../../../../src/dsh/dshCloudGuide.css'

/**
 * DSH「我的」右栏：随造对象（登录网页）+ 本人设备名单 + 汇合服务。
 * 栏内不出「去互联连接」；发现与配对只在首页「互联」。
 */
export function DshMineAdminApp() {
  const [toast, setToast] = useState('')
  const [error, setError] = useState('')

  const onMessage = (msg: string) => {
    setError('')
    setToast(msg)
  }
  const onError = (msg: string) => {
    setToast('')
    setError(msg)
  }

  return (
    <div
      className="page apps-page dsh-mine-admin"
      data-testid="dsh-mine-admin-root"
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
      {toast ? (
        <p
          className="field-hint"
          data-testid="dsh-mine-admin-toast"
          style={{ margin: '8px 12px 0' }}
        >
          {toast}
        </p>
      ) : null}
      {error ? (
        <p
          className="field-hint"
          style={{ color: '#b42318', margin: '8px 12px 0' }}
          data-testid="dsh-mine-admin-error"
        >
          {error}
        </p>
      ) : null}
      <div data-testid="dsh-mine-admin-objects" style={{ padding: '8px 0 4px' }}>
        <MineObjectsPanel onMessage={onMessage} onError={onError} />
      </div>
      <div data-testid="dsh-mine-admin-devices" style={{ padding: '8px 0 4px' }}>
        <MineDevicesPanel
          onMessage={onMessage}
          onError={onError}
        />
      </div>
      <div data-testid="dsh-mine-admin-hub" style={{ flex: 1, minHeight: 0 }}>
        <DshCloudGuideApp />
      </div>
    </div>
  )
}
