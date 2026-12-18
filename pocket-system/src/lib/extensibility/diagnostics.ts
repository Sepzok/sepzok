import type { HostPluginBlockingReason } from '../capability/reconcile.ts'
import type { ExtDiagnostic, ExtDiagnosticCode } from './types.ts'

export function extCodeForHostBlocking(
  reason: HostPluginBlockingReason,
): ExtDiagnosticCode {
  return `host.${reason.kind}` as ExtDiagnosticCode
}

export function formatExtDiagnostic(d: ExtDiagnostic): string {
  return d.detail ? `${d.code}: ${d.detail}` : d.code
}

export function diagnostic(
  code: ExtDiagnosticCode,
  severity: ExtDiagnostic['severity'],
  detail?: string,
): ExtDiagnostic {
  return detail ? { code, severity, detail } : { code, severity }
}
