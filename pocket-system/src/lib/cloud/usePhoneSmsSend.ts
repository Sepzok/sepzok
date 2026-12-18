import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useT } from '../i18n/react'
import { formatUnknownError, isSmsSendRateLimited } from './commercial-core.ts'

export const SMS_SEND_COOLDOWN_SEC = 60

export function usePhoneSmsSend(
  onSendCode?: (phone: string) => void | Promise<void>,
  onError?: (msg: string) => void,
) {
  const t = useT()
  const sendLock = useRef(false)
  const [sendBusy, setSendBusy] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [sendOk, setSendOk] = useState<string | null>(null)
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (cooldown <= 0) return
    const id = window.setTimeout(() => setCooldown((n) => n - 1), 1000)
    return () => window.clearTimeout(id)
  }, [cooldown])

  const send = async (phone: string) => {
    if (!onSendCode || sendLock.current || cooldown > 0 || !phone.trim()) return
    sendLock.current = true
    flushSync(() => {
      setSendBusy(true)
      setSendError(null)
      setSendOk(null)
    })
    try {
      await onSendCode(phone.trim())
      setCooldown(SMS_SEND_COOLDOWN_SEC)
      setSendOk(t('chrome.inviteGate.smsSent'))
    } catch (err) {
      const msg = formatUnknownError(err, t('errors.cloud.smsSendFailed'))
      setSendError(msg)
      setSendOk(null)
      onError?.(msg)
      if (isSmsSendRateLimited(err)) setCooldown(SMS_SEND_COOLDOWN_SEC)
    } finally {
      sendLock.current = false
      setSendBusy(false)
    }
  }

  const label =
    cooldown > 0
      ? t('chrome.inviteGate.sendSmsWait', { n: cooldown })
      : sendBusy
        ? t('chrome.inviteGate.sending')
        : t('chrome.inviteGate.sendSms')

  return { sendBusy, sendError, sendOk, cooldown, send, label }
}
