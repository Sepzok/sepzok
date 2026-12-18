import { t } from '../i18n/runtime.ts'
import type { RuntimeErrorPayload } from '../../types'

function formatRuntimeErrorLocation(e: RuntimeErrorPayload): string {
  if (!e.source && !e.lineno) return ''
  const source = e.source || 'unknown'
  const line = e.lineno || 0
  const col = e.colno || 0
  const isSrcdoc = /srcdoc/i.test(source) || source === 'unknown'
  if (isSrcdoc) {
    return t('errors.runtime.locationSrcdoc', { line, col })
  }
  return t('errors.runtime.locationPreview', { source, line, col })
}

/** Format runtime errors for Agent / UI. Location lines must not look like syntax. */
export function formatRuntimeErrors(errors: RuntimeErrorPayload[]): string {
  return errors
    .slice(0, 8)
    .map((e, i) => {
      const loc = formatRuntimeErrorLocation(e)
      const stack = e.stack ? t('errors.runtime.stackPrefix', { stack: e.stack }) : ''
      return `${i + 1}. [${e.type}] ${e.message}${loc}${stack}`
    })
    .join('\n\n')
}
