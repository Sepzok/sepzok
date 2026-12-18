/**
 * Fixed-height slot for a settings row whose content depends on async data.
 * The slot exists from the first frame, so rows above and below never move
 * when the data arrives; the real row replaces it in the same position.
 */
export function SettingsPendingRow({ className }: { className?: string }) {
  return (
    <div
      className={`settings-pending-row${className ? ` ${className}` : ''}`}
      aria-busy="true"
      role="presentation"
    />
  )
}
