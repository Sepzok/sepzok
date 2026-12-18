import { validateWebhookUrl } from './webhookSettings.ts'
import { t } from '../i18n/runtime.ts'

export class WebhookReportError extends Error {
  readonly status?: number

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'WebhookReportError'
    this.status = status
  }
}

function assertConfiguredUrl(url: string): string {
  const v = validateWebhookUrl(url)
  if (v.ok === false) throw new WebhookReportError(v.error)
  if (!v.url) {
    throw new WebhookReportError(t('errors.diagnostics.webhookNotConfigured'))
  }
  return v.url
}

async function postJson(url: string, body: unknown): Promise<void> {
  const target = assertConfiguredUrl(url)
  let res: Response
  try {
    res = await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    throw new WebhookReportError(t('errors.diagnostics.webhookNetwork', { message: msg }))
  }
  if (!res.ok) {
    const snippet = (await res.text().catch(() => '')).slice(0, 200)
    throw new WebhookReportError(
      t('errors.diagnostics.webhookHttp', {
        status: res.status,
        detail: snippet
          ? t('errors.diagnostics.webhookHttpDetail', { snippet })
          : '',
      }),
      res.status,
    )
  }
}

/** Minimal connectivity check — user-triggered only. */
export async function pingDiagnosticWebhook(url: string): Promise<void> {
  await postJson(url, { type: 'pocket-diagnostic-ping', v: 1 })
}

/** POST a built diagnostic pack. Never attaches API keys as headers. */
export async function postDiagnosticWebhook(
  url: string,
  pack: unknown,
): Promise<void> {
  await postJson(url, pack)
}
