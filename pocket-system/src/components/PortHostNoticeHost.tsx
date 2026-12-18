import { useSyncExternalStore } from 'react'
import { Button } from './Button'
import { Notice } from './Notice'
import { useT } from '../lib/i18n/react'
import {
  confirmPortHostNoticeView,
  dismissPortHostNotice,
  getPortHostNotice,
  subscribePortHostNotice,
} from '../lib/scene/portHostNotice'
import { openPortRouterApp } from '../lib/scene/router'

function subscribe(fn: () => void) {
  return subscribePortHostNotice(fn)
}

function getSnapshot() {
  return getPortHostNotice()
}

export function PortHostNoticeHost() {
  const t = useT()
  const notice = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  if (!notice) return null

  const view = () => {
    const id = confirmPortHostNoticeView()
    if (!id) return
    try {
      openPortRouterApp(id)
    } catch (err) {
      console.error('[sepzok] port notice open', err)
    }
  }

  return (
    <div className="port-host-notice-host" data-testid="port-host-notice">
      <Notice
        layout="overlay"
        tone={notice.kind === 'error' ? 'error' : 'ok'}
        compact
        actions={
          notice.kind === 'success' ? (
            <Button
              size="sm"
              variant="primary"
              data-testid="port-host-notice-view"
              onClick={view}
            >
              {t('chrome.ports.notice.view')}
            </Button>
          ) : undefined
        }
        onDismiss={dismissPortHostNotice}
      >
        {notice.kind === 'success'
          ? t('chrome.ports.notice.written', { name: notice.appName })
          : t('chrome.ports.notice.failed', { name: notice.appName })}
      </Notice>
    </div>
  )
}
