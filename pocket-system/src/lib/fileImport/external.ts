import { PERSONAL_WEB } from '../personalWeb.ts'
import { capabilityOn } from '../capability/query.ts'
import { reportShellDebug } from '../diagnostics/shellDebug.ts'
import { t } from '../i18n/runtime.ts'

export function externalFileImportOn(): boolean {
  return !PERSONAL_WEB && capabilityOn('fileImport.external')
}

export function externalFileImportForbiddenMessage(): string {
  return t('library.import.externalOff')
}

export function assertExternalFileImportAllowed(): void {
  if (externalFileImportOn()) return
  reportShellDebug({
    phase: 'open_run',
    message: 'fileImport.external is off',
    tags: ['fileImport', 'external_off'],
    data: { capability: 'fileImport.external' },
    persist: true,
  })
  throw new Error(externalFileImportForbiddenMessage())
}