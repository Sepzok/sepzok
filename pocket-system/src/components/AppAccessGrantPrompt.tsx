import { useState } from 'react'
import { upsertAppAccessGrant, type AppAccessScope } from '../lib/appAccess'
import { recordAndKeepMessage } from '../lib/diagnostics/userFacingError.ts'
import { useT } from '../lib/i18n/react'
import { Button } from './Button'
import { Notice } from './Notice'
import { Modal } from './Modal'

interface Props {
  targetAppId: string
  targetName: string
  scope?: AppAccessScope
  onDismiss: () => void
  onGranted: () => void
  onGoSettings?: () => void
}

export function AppAccessGrantPrompt({
  targetAppId,
  targetName,
  scope = 'summarize_code',
  onDismiss,
  onGranted,
  onGoSettings,
}: Props) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const invoke = scope === 'invoke'
  const prefix = invoke ? 'prompts.appAccessGrant.invoke' : 'prompts.appAccessGrant'

  const grant = async () => {
    setBusy(true)
    setError('')
    try {
      await upsertAppAccessGrant({
        principal: 'agent',
        targetAppId,
        scopes: [scope],
        createdAt: Date.now(),
      })
      onGranted()
    } catch (err) {
      setError(
        recordAndKeepMessage(err, '', { kind: 'host', tags: ['app-access'] }),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      className="decision-surface"
      title={t(`${prefix}.title`)}
      confirmLabel={t(`${prefix}.confirm`)}
      busy={busy}
      onCancel={onDismiss}
      onConfirm={() => void grant()}
      footerStart={
        onGoSettings ? (
          <Button variant="ghost" onClick={onGoSettings} disabled={busy}>
            {t('prompts.appAccessGrant.goSettings')}
          </Button>
        ) : null
      }
    >
      <p>
        {t(`${prefix}.body`, {
          targetName: targetName || targetAppId,
        })}
      </p>
      {invoke ? (
        <ul style={{ margin: '0.5rem 0 0', paddingLeft: '1.2rem' }}>
          <li>{t('prompts.appAccessGrant.invoke.bullet.opensWithContent')}</li>
          <li>{t('prompts.appAccessGrant.invoke.bullet.revokeInSettings')}</li>
        </ul>
      ) : (
        <ul style={{ margin: '0.5rem 0 0', paddingLeft: '1.2rem' }}>
          <li>{t('prompts.appAccessGrant.bullet.noLocalData')}</li>
          <li>{t('prompts.appAccessGrant.bullet.noRawToAgent')}</li>
          <li>{t('prompts.appAccessGrant.bullet.llmIndependent')}</li>
        </ul>
      )}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </Modal>
  )
}
