import { useState } from 'react'
import { Button } from './Button'
import { useT } from '../lib/i18n/react'
import { loadSettings } from '../lib/settings'
import {
  formatAiProviderTestFail,
  formatAiProviderTestOk,
  pickProviderTestModel,
  resolveAiProviderTestAvailability,
  testAiProvider,
} from '../lib/llm/providerTest.ts'
import { findProvider } from '../lib/llm/aiProviders.ts'
import { ApiConfigError, ApiRequestError } from '../lib/chatClient'
import type { ApiSettings } from '../types'

type Props = {
  settings?: ApiSettings
  providerId: string
  modelId?: string
  size?: 'sm' | 'md'
  variant?: 'primary' | 'ghost' | 'default'
  className?: string
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}

export function AiProviderQuickTestButton({
  settings: settingsProp,
  providerId,
  modelId,
  size = 'sm',
  variant = 'ghost',
  className,
  onMessage,
  onError,
}: Props) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const settings = settingsProp ?? loadSettings()
  const avail = resolveAiProviderTestAvailability(settings, providerId, modelId)

  const run = () => {
    void (async () => {
      setBusy(true)
      try {
        const snap = settingsProp ?? loadSettings()
        const provider = findProvider(snap.providers, providerId)
        const model = provider
          ? pickProviderTestModel(provider, modelId)
          : modelId || snap.model
        const reply = await testAiProvider(snap, providerId, modelId)
        onMessage?.(formatAiProviderTestOk(model, reply))
      } catch (err) {
        const snap = settingsProp ?? loadSettings()
        const provider = findProvider(snap.providers, providerId)
        const model = provider
          ? pickProviderTestModel(provider, modelId)
          : modelId || snap.model
        const raw =
          err instanceof ApiConfigError || err instanceof ApiRequestError
            ? err.message
            : err instanceof Error
              ? err.message
              : String(err)
        onError?.(formatAiProviderTestFail(model, raw))
      } finally {
        setBusy(false)
      }
    })()
  }

  return (
    <Button
      type="button"
      size={size}
      variant={variant}
      className={className}
      disabled={busy || !avail.ready}
      title={!avail.ready ? avail.blocked : undefined}
      onClick={(e) => {
        e.stopPropagation()
        run()
      }}
    >
      {busy ? t('settings.ai.testing') : t('settings.ai.quickTest')}
    </Button>
  )
}
