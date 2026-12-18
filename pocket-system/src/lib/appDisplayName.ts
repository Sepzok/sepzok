/** Stored names that read as a verb / action in menus. */
const PLACEHOLDER_APP_NAMES = new Set([
  '新应用',
  '新建应用',
  '未命名应用',
  'New app',
  'Untitled app',
])

export function isPlaceholderAppName(name: string): boolean {
  return PLACEHOLDER_APP_NAMES.has(name.trim())
}

/** Menu / list label: keep a real name, show the unnamed noun for leftovers. */
export function displayAppName(name: string, unnamedLabel: string): string {
  const trimmed = name.trim()
  if (!trimmed || isPlaceholderAppName(trimmed)) return unnamedLabel
  return trimmed
}
