import { useState } from 'react'
import { Button } from '../Button'
import { Field, TextInput } from '../Field'
import { SettingsActionRow } from '../SettingsActionRow'
import { SettingsGroup } from '../SettingsGroup'
import { useT } from '../../lib/i18n/react'
import { recordAndSoftMessage } from '../../lib/diagnostics/userFacingError'
import {
  clearWebhookUrl,
  loadWebhookUrl,
  saveWebhookUrl,
  validateWebhookUrl,
} from '../../lib/diagnostics/webhookSettings'
import { pingDiagnosticWebhook } from '../../lib/diagnostics/webhookReport'

export function OnlineWebhookPage({
  onMessage,
  onError,
}: {
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}) {
  const t = useT()
  const [webhookDraft, setWebhookDraft] = useState(() => loadWebhookUrl())
  const [busy, setBusy] = useState(false)
  const webhookValidation = validateWebhookUrl(webhookDraft)

  return (
    <div className="settings-stack">
      <SettingsGroup footer={t('settings.diagnostics.webhook.hint')}>
        <Field
          label={t('settings.diagnostics.webhook.label')}
          action={
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                try {
                  saveWebhookUrl(webhookDraft)
                  onMessage?.(t('settings.diagnostics.webhook.saved'))
                } catch (err) {
                  onError?.(
                    recordAndSoftMessage(err, {
                      kind: 'host',
                      tags: ['diagnostics', 'webhook'],
                    }),
                  )
                }
              }}
            >
              {t('settings.diagnostics.webhook.save')}
            </Button>
          }
        >
          <TextInput
            value={webhookDraft}
            onChange={(e) => setWebhookDraft(e.target.value)}
            placeholder="https://"
            autoComplete="off"
          />
        </Field>
        <SettingsActionRow
          title={t('settings.diagnostics.webhook.test')}
          disabled={!webhookValidation.ok}
          busy={busy}
          busyLabel={t('settings.common.loading')}
          onClick={() => {
            void (async () => {
              setBusy(true)
              try {
                await pingDiagnosticWebhook(webhookDraft.trim())
                onMessage?.(t('settings.diagnostics.webhook.testOk'))
              } catch (err) {
                onError?.(
                  recordAndSoftMessage(err, {
                    kind: 'host',
                    tags: ['diagnostics', 'webhook-test'],
                  }),
                )
              } finally {
                setBusy(false)
              }
            })()
          }}
        />
      </SettingsGroup>
      <SettingsGroup>
        <SettingsActionRow
          title={t('settings.common.clearForm')}
          danger
          onClick={() => {
            clearWebhookUrl()
            setWebhookDraft('')
            onMessage?.(t('settings.diagnostics.webhook.cleared'))
          }}
        />
      </SettingsGroup>
    </div>
  )
}
