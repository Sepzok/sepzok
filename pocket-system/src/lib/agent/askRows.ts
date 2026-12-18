/** User-facing confirm table on ask_user (everyday words, not API names). */

export type AskTableRow = {
  label: string
  detail: string
}

export const ASK_ROWS_MAX = 3
export const ASK_ROW_LABEL_MAX = 8
export const ASK_ROW_DETAIL_MAX = 18

const JARGON_RE =
  /sepzap|chat_completions|requestedCapabilities|capability|LLM|chat[_.\s-]?completions|\bAPI\b|\bASR\b|\bTTS\b|whisper|\btoken\b|\bKey\b|网关|授权|大模型|小模型|语音合成|语音识别|接口/i

export function normalizeAskRows(raw: unknown): AskTableRow[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined
  const rows: AskTableRow[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
    const rec = item as Record<string, unknown>
    const label = String(rec.label ?? rec.name ?? '').trim()
    const detail = String(rec.detail ?? rec.help ?? '').trim()
    if (!label || !detail) continue
    rows.push({
      label: Array.from(label).slice(0, ASK_ROW_LABEL_MAX).join(''),
      detail: Array.from(detail).slice(0, ASK_ROW_DETAIL_MAX).join(''),
    })
    if (rows.length >= ASK_ROWS_MAX) break
  }
  return rows.length ? rows : undefined
}

export function askRowsNeedRewrite(rows?: AskTableRow[]): string | null {
  if (!rows?.length) return null
  const blob = rows.map((row) => `${row.label}\n${row.detail}`).join('\n')
  if (JARGON_RE.test(blob)) {
    return '确认表须写给人看的结果（如「写完收成一条」），不要写模型、接口、授权等说法'
  }
  return null
}

export function withAskRows<T extends object>(
  base: T,
  rows?: AskTableRow[],
): T & { rows?: AskTableRow[] } {
  if (!rows?.length) return base
  return { ...base, rows }
}
