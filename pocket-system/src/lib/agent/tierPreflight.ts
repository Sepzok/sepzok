/** Shared JSON object scrape for short classifier replies (end-check, etc.). */

type JsonObject = Record<string, unknown>

export function extractJsonObject(text: string): JsonObject | null {
  const trimmed = text.trim()
  if (!trimmed) return null
  try {
    return JSON.parse(trimmed) as JsonObject
  } catch {
    const start = trimmed.indexOf('{')
    const end = trimmed.lastIndexOf('}')
    if (start < 0 || end <= start) return null
    try {
      return JSON.parse(trimmed.slice(start, end + 1)) as JsonObject
    } catch {
      return null
    }
  }
}
