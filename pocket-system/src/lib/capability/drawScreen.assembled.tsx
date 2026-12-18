import { useCallback, useMemo, useState, type ReactNode } from 'react'
import type { DrawDoc } from 'sepzok-draw/core'
import { Button } from '../../components/Button'
import { HostToast } from '../../components/HostToast'
import { PageBackButton } from '../../components/PageBackButton'
import { DrawScreen } from '../../../plugins/module-draw/web/DrawScreen.tsx'
import { recordAndSoftMessage } from '../diagnostics/userFacingError'
import { grantDraw, isDrawGranted } from '../draw/grant.ts'
import {
  isDrawHostLlmReady,
  runDrawHostChat,
  type DrawHostChatMessage,
} from '../draw/hostLlm.ts'
import { useT } from '../i18n/react'
import { generateHostImage, isImageGenerationReady } from '../llm/imageGeneration.ts'
import { providerSupportsVision } from '../llm/visionCapability.ts'
import type { ApiSettings } from '../../types'

function DrawBackButton({ onClick }: { onClick: () => void }) {
  return <PageBackButton onClick={onClick} />
}

function DrawGrantButton({
  onClick,
  children,
}: {
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button variant="primary" onClick={onClick}>
      {children}
    </Button>
  )
}

function DrawToast({
  message,
  tone,
  onDismiss,
}: {
  message: string
  tone?: 'error'
  onDismiss: () => void
}) {
  return <HostToast message={message} tone={tone} onDismiss={onDismiss} />
}

export function DrawView({
  settings,
  onBack,
  initialDoc,
  onDeliver,
}: {
  settings: ApiSettings
  onBack: () => void
  initialDoc?: DrawDoc
  onDeliver?: (
    png: ArrayBuffer,
    doc: DrawDoc,
    extras?: {
      sheet?: { png: ArrayBuffer; frames: unknown }
      parts?: Array<{ name: string; png: ArrayBuffer }>
    },
  ) => Promise<{ name: string; updated: boolean }>
}) {
  const t = useT()
  const [granted, setGranted] = useState(() => isDrawGranted())
  const [toast, setToast] = useState('')
  const [toastError, setToastError] = useState('')
  const llmReady = useMemo(() => isDrawHostLlmReady(settings), [settings])
  const imageGenReady = useMemo(() => isImageGenerationReady(settings), [settings])
  const chatCompletions = useCallback(
    (messages: DrawHostChatMessage[], tools: unknown[]) =>
      runDrawHostChat(settings, messages, tools),
    [settings],
  )
  const visionReady = useMemo(() => providerSupportsVision(settings), [settings])
  const handleDeliver = useCallback(
    async (
      png: ArrayBuffer,
      doc: unknown,
      extras?: {
        sheet?: { png: ArrayBuffer; frames: unknown }
        parts?: Array<{ name: string; png: ArrayBuffer }>
      },
    ) => {
      if (!onDeliver) return
      try {
        const result = await onDeliver(png, doc as DrawDoc, extras)
        setToastError('')
        setToast(
          result.updated
            ? t('settings.draw.deliveredUpdate', { name: result.name })
            : t('settings.draw.delivered', { name: result.name }),
        )
      } catch (err) {
        setToast('')
        setToastError(recordAndSoftMessage(err, { kind: 'host', tags: ['draw'] }))
      }
    },
    [onDeliver, t],
  )

  return (
    <DrawScreen
      host={{
        kind: 'pocket',
        onBack,
        llmReady,
        chatCompletions: llmReady ? chatCompletions : undefined,
        imageGenReady,
        visionReady,
        generateImage: imageGenReady
          ? (prompt, size) => generateHostImage(settings, prompt, size)
          : undefined,
        initialDoc,
        onDeliver: handleDeliver,
      }}
      granted={granted}
      onBack={onBack}
      onGrant={() => {
        grantDraw()
        setGranted(true)
      }}
      pageTitle={t('settings.draw.pageTitle')}
      grantBody={t('settings.draw.grant.body')}
      grantLabel={t('settings.draw.grant.open')}
      toast={toast}
      toastError={toastError}
      onDismissToast={() => setToast('')}
      onDismissToastError={() => setToastError('')}
      BackButton={DrawBackButton}
      GrantButton={DrawGrantButton}
      Toast={DrawToast}
    />
  )
}
