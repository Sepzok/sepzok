import { useCallback, useEffect, useMemo, useState } from 'react'
import { useT } from '../lib/i18n/react'
import { canUseOnDeviceLlm, readOnDeviceRecommend } from '../lib/llm/ondevice/infer.ts'
import { callOnDeviceMemoryRpc, canUseOnDeviceMemoryBridge } from '../lib/ondevice/memory.ts'
import {
  ONDEVICE_RUNTIME_LOG_EVENT,
  clearOnDeviceRuntimeLogs,
  filterOnDeviceRuntimeLogs,
  formatOnDeviceRuntimeLogLine,
  formatOnDeviceRuntimeLogText,
  readOnDeviceRuntimeLogs,
  type OnDeviceRuntimeLogEntry,
  type OnDeviceRuntimeNativeStatus,
} from '../lib/ondevice/runtimeLog.ts'
import { Button } from './Button'
import { SettingsGroup } from './SettingsGroup'
import { SettingsGroupItem } from './SettingsGroupItem'

const POLL_MS = 2000
const COMPACT_LIMIT = 16

export function OnDeviceRuntimeLogPanel(props: {
  kinds?: readonly string[]
  compact?: boolean
}) {
  const t = useT()
  const engineReady =
    (canUseOnDeviceLlm() && readOnDeviceRecommend().available) ||
    (canUseOnDeviceMemoryBridge() &&
      callOnDeviceMemoryRpc('status').body.available === true)
  const [entries, setEntries] = useState<OnDeviceRuntimeLogEntry[]>([])
  const [native, setNative] = useState<OnDeviceRuntimeNativeStatus>('unavailable')
  const [nativeError, setNativeError] = useState('')
  const [copied, setCopied] = useState(false)

  const refresh = useCallback(() => {
    const snap = readOnDeviceRuntimeLogs()
    setEntries(snap.entries)
    setNative(snap.native)
    setNativeError(snap.nativeError || '')
  }, [])

  useEffect(() => {
    refresh()
    const onLog = () => refresh()
    window.addEventListener(ONDEVICE_RUNTIME_LOG_EVENT, onLog)
    const timer = window.setInterval(refresh, POLL_MS)
    return () => {
      window.removeEventListener(ONDEVICE_RUNTIME_LOG_EVENT, onLog)
      window.clearInterval(timer)
    }
  }, [refresh])

  const filtered = useMemo(
    () => filterOnDeviceRuntimeLogs(entries, props.kinds),
    [entries, props.kinds],
  )
  const shown = props.compact ? filtered.slice(-COMPACT_LIMIT) : filtered
  const lines = shown.map(formatOnDeviceRuntimeLogLine)

  const onCopy = () => {
    const text = formatOnDeviceRuntimeLogText(filtered)
    if (!text) return
    void navigator.clipboard.writeText(text).then(
      () => {
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1600)
      },
      () => {},
    )
  }

  const onClear = () => {
    clearOnDeviceRuntimeLogs()
    refresh()
    setCopied(false)
  }

  const nativeNotice =
    native === 'unsupported'
      ? { kind: 'limit' as const, text: t('settings.ondevice.logNativeUnsupported') }
      : native === 'error'
        ? {
            kind: 'error' as const,
            text: t('settings.ondevice.logNativeError', { error: nativeError || '—' }),
          }
        : !engineReady || (native === 'unavailable' && !canUseOnDeviceMemoryBridge())
          ? { kind: 'status' as const, text: t('settings.ondevice.logNeedAndroid') }
          : null
  const footer =
    nativeNotice?.kind === 'limit'
      ? nativeNotice.text
      : t(props.compact ? 'settings.ondevice.logHintCompact' : 'settings.ondevice.logHint')

  return (
    <SettingsGroup title={t('settings.ondevice.log')} footer={footer}>
      {nativeNotice && nativeNotice.kind !== 'limit' ? (
        <SettingsGroupItem>
          <p
            className={
              nativeNotice.kind === 'error'
                ? 'settings-speech-error'
                : 'settings-section-preview'
            }
          >
            {nativeNotice.text}
          </p>
        </SettingsGroupItem>
      ) : null}
      <SettingsGroupItem>
        <div className="ondevice-log-toolbar">
          <Button size="sm" variant="ghost" onClick={refresh}>
            {t('settings.ondevice.logRefresh')}
          </Button>
          <Button size="sm" variant="ghost" onClick={onCopy} disabled={!filtered.length}>
            {copied ? t('settings.ondevice.logCopied') : t('settings.ondevice.logCopy')}
          </Button>
          {props.compact ? null : (
            <Button size="sm" variant="ghost" onClick={onClear} disabled={!filtered.length}>
              {t('settings.ondevice.logClear')}
            </Button>
          )}
        </div>
        {lines.length ? (
          <pre className="ondevice-log-pre" tabIndex={0}>
            {lines.join('\n')}
          </pre>
        ) : (
          <p className="settings-section-preview">{t('settings.ondevice.logEmpty')}</p>
        )}
      </SettingsGroupItem>
    </SettingsGroup>
  )
}
