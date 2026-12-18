import { t } from '../lib/i18n/runtime.ts'
import { Button } from './Button'

export function HostRetryScreen({
  onRetry,
  fill = false,
}: {
  onRetry: () => void
  fill?: boolean
}) {
  return (
    <div
      className={
        fill ? 'host-boot-retry host-boot-retry--fill' : 'host-boot-retry'
      }
    >
      <p className="host-boot-retry-msg">{t('chrome.boot.pageFailed')}</p>
      <Button variant="primary" onClick={onRetry}>
        {t('chrome.boot.retry')}
      </Button>
    </div>
  )
}

/** Pre-React boot failure (bridge wait / createRoot). Same copy and chrome as HostRetryScreen. */
export function mountHostRetry(root: HTMLElement, onRetry: () => void): void {
  root.replaceChildren()
  const wrap = document.createElement('div')
  wrap.className = 'host-boot-retry host-boot-retry--fill'
  const message = document.createElement('p')
  message.className = 'host-boot-retry-msg'
  message.textContent = t('chrome.boot.pageFailed')
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'btn btn-primary'
  button.textContent = t('chrome.boot.retry')
  button.addEventListener('click', onRetry)
  wrap.append(message, button)
  root.append(wrap)
}
