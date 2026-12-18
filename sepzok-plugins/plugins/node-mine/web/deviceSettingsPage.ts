import {
  createElement,
  useEffect,
  useState,
  type ComponentType,
  type ReactElement,
} from 'react'
import { reportProcessError } from '../../../src/lib/diagnostics/reportProcessError.ts'

type PanelProps = {
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}

type ToastProps = {
  message: string
  tone?: 'error'
  onDismiss: () => void
}

type Chrome = {
  MineDevicesPanel: ComponentType<PanelProps>
  HostToast: ComponentType<ToastProps>
}

/** Body of the plugin section `plugin:node-mine`; the 设备与互联 hub is a kernel page. */
export function DeviceSettingsPage(): ReactElement {
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [chrome, setChrome] = useState<Chrome | null>(null)
  useEffect(() => {
    let gone = false
    void Promise.all([
      import('./components/MineDevicesPanel.tsx'),
      import('../../../src/components/HostToast.tsx'),
    ]).then(([panel, toast]) => {
      if (gone) return
      setChrome({
        MineDevicesPanel: panel.MineDevicesPanel,
        HostToast: toast.HostToast,
      })
    })
    return () => {
      gone = true
    }
  }, [])
  const showError = (msg: string) => {
    setMessage('')
    if (msg.trim()) {
      reportProcessError(msg, {
        kind: 'host',
        tags: ['settings', 'node-mine'],
      })
    }
    setError(msg)
  }
  return createElement(
    'div',
    { className: 'settings-stack', 'data-testid': 'settings-plugin-node-mine' },
    chrome
      ? createElement(chrome.HostToast, {
          message,
          onDismiss: () => setMessage(''),
        })
      : null,
    chrome
      ? createElement(chrome.HostToast, {
          message: error,
          tone: 'error',
          onDismiss: () => setError(''),
        })
      : null,
    chrome
      ? createElement(chrome.MineDevicesPanel, {
          onMessage: setMessage,
          onError: showError,
        })
      : null,
  )
}
