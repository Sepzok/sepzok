/** Never-opened light-app mark: text badge (新 / New), not an empty dot. */
export function AppNewDot({ label }: { label: string }) {
  return (
    <span className="app-new-badge" aria-hidden>
      {label}
    </span>
  )
}
