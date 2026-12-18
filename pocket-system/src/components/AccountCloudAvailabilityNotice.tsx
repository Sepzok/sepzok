import { Button } from './Button'
import { Notice } from './Notice'
import { useT } from '../lib/i18n/react'

type Props = {
  status: 'unavailable' | 'error'
  message?: string | null
  refreshing: boolean
  onRefresh: () => void
}

/** Region gate for online login entries. Unavailable and unverifiable are different states. */
export function AccountCloudAvailabilityNotice({
  status,
  message,
  refreshing,
  onRefresh,
}: Props) {
  const t = useT()
  if (status === 'error') {
    return (
      <Notice
        layout="callout"
        tone="error"
        actions={
          <Button
            size="sm"
            disabled={refreshing}
            loading={refreshing}
            onClick={onRefresh}
          >
            {t('settings.cloud.account.retry')}
          </Button>
        }
      >
        <p>{t('settings.cloud.account.regionCheckFailed')}</p>
      </Notice>
    )
  }
  return (
    <Notice
      layout="callout"
      tone="warn"
      actions={
        <Button
          size="sm"
          disabled={refreshing}
          loading={refreshing}
          onClick={onRefresh}
        >
          {t('settings.common.refresh')}
        </Button>
      }
    >
      <p>{message || t('settings.cloud.account.regionUnavailable')}</p>
      <p>{t('settings.cloud.account.regionUnavailableLocal')}</p>
    </Notice>
  )
}
