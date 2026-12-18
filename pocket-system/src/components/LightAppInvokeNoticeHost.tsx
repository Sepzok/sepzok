import { useSyncExternalStore } from 'react'
import { Button } from './Button'
import { Notice } from './Notice'
import { useT } from '../lib/i18n/react'
import {
  confirmLightAppInvokeFix,
  dismissLightAppInvokeNotice,
  getLightAppInvokeNotice,
  subscribeLightAppInvokeNotice,
} from '../lib/capability/lightAppInvokeNotice'
import type { LightAppInvokeCode } from '../lib/capability/lightAppInvokeError'

function subscribe(fn: () => void) {
  return subscribeLightAppInvokeNotice(fn)
}

function getSnapshot() {
  return getLightAppInvokeNotice()
}

function noticeCopyKey(code: LightAppInvokeCode): string {
  if (code === 'no_route') return 'chrome.invoke.notice.no_route'
  if (code === 'bad_payload') return 'chrome.invoke.notice.bad_payload'
  if (code === 'no_answer') return 'chrome.invoke.notice.no_answer'
  if (code === 'not_found' || code === 'bad_id') return 'chrome.invoke.notice.not_found'
  return 'chrome.invoke.notice.generic'
}

function fixDraftKey(code: LightAppInvokeCode): string {
  if (code === 'no_route') return 'chrome.invoke.fix.no_route'
  if (code === 'bad_payload') return 'chrome.invoke.fix.bad_payload'
  if (code === 'no_answer') return 'chrome.invoke.fix.no_answer'
  if (code === 'not_found' || code === 'bad_id') return 'chrome.invoke.fix.not_found'
  return 'chrome.invoke.fix.generic'
}

export function LightAppInvokeNoticeHost(props: {
  activeStudioAppId?: string | null
  onFix: (input: { appId: string; seedDraft: string }) => void
}) {
  const t = useT()
  const notice = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  if (!notice) return null

  const name = notice.calleeName || notice.callerName
  const already = Boolean(
    props.activeStudioAppId && props.activeStudioAppId === notice.fixAppId,
  )

  const fix = () => {
    const picked = confirmLightAppInvokeFix()
    if (!picked) return
    if (props.activeStudioAppId && props.activeStudioAppId === picked.fixAppId) {
      return
    }
    const seedDraft = t(fixDraftKey(picked.code), {
      caller: picked.callerName,
      callee: picked.calleeName || picked.callerName,
    })
    props.onFix({ appId: picked.fixAppId, seedDraft })
  }

  return (
    <div className="port-host-notice-host">
      <Notice
        layout="overlay"
        tone="error"
        compact
        actions={
          already ? undefined : (
            <Button
              size="sm"
              variant="primary"
              data-testid="light-app-invoke-fix"
              onClick={fix}
            >
              {t('chrome.invoke.notice.fix')}
            </Button>
          )
        }
        onDismiss={dismissLightAppInvokeNotice}
      >
        {t(noticeCopyKey(notice.code), { name })}
      </Notice>
    </div>
  )
}
