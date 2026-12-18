# Legacy pocket-system CloudBase is shut down.
# A hosting deploy to that env hangs the CLI instead of returning an error.
# Callers still invoke this after the primary zaoget upload; it must return immediately.

mirror_static_hosting_to_legacy() {
  local label="${3:-${2:-hosting}}"
  echo "Skip legacy mirror for $label (legacy CloudBase env is shut down)."
  return 0
}
