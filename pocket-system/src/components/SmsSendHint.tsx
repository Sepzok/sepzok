/**
 * Inline result line under a verification-code field.
 * Plain text, no icon and no box: success is muted, failure is danger red.
 */
export function SmsSendHint({
  sendError,
  sendOk,
}: {
  sendError: string | null
  sendOk: string | null
}) {
  if (sendError) {
    return (
      <p className="form-field-inline-hint is-error" role="alert">
        {sendError}
      </p>
    )
  }
  if (sendOk) {
    return (
      <p className="form-field-inline-hint" role="status">
        {sendOk}
      </p>
    )
  }
  return null
}
