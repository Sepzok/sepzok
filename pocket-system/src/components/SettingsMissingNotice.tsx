/** One-line notice for a settings page whose target no longer exists. */
export function SettingsMissingNotice({ message }: { message: string }) {
  return (
    <div className="settings-page-intro">
      <p className="field-hint">{message}</p>
    </div>
  )
}
