/**
 * Send-code action for the trailing slot of the code row: right end of the
 * input row, a divider on its left, and a fixed width so the countdown label
 * never shifts the row. Styles: `.form-field-row-action--sms`.
 */
export function SmsSendAction({
  label,
  sending,
  disabled,
  onClick,
}: {
  label: string
  sending: boolean
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className="form-field-row-action form-field-row-action--sms"
      aria-busy={sending}
      disabled={disabled}
      onClick={onClick}
    >
      {label}
    </button>
  )
}
