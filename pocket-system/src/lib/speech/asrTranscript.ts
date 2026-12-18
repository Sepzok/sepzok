/**
 * Drop known ASR caption hallucinations. Real short replies like 谢谢 / 嗯 stay.
 */

const EXACT = new Set([
  '谢谢观看',
  '感谢观看',
  '谢谢收看',
  '请订阅',
  '字幕志愿者',
  'thanks for watching',
  'thank you for watching',
  'thanks for listening',
  'please subscribe',
  'please like and subscribe',
  'null',
  '【音乐】',
  '[音乐]',
  '(音乐)',
  '（音乐）',
])

const PATTERNS = [
  /^字幕(由|志愿者)/,
  /^thanks for watching\b/i,
  /^thank you for watching\b/i,
  /^please subscribe\b/i,
  /^♪+$/,
  /^[\s.。,，!！?？~…·]+$/,
]

function foldTranscript(text: string): string {
  return text
    .toLowerCase()
    .replace(/<\|[^|]*\|>/g, '')
    .replace(/[\s.。,，!！?？~…·'"`“”‘’]+/g, '')
}

export function sanitizeAsrTranscript(text: string): string {
  const raw = String(text || '').replace(/<\|[^|]*\|>/g, '').trim()
  if (!raw) return ''
  const folded = foldTranscript(raw)
  if (!folded) return ''
  if (EXACT.has(raw) || EXACT.has(raw.toLowerCase()) || EXACT.has(folded)) {
    return ''
  }
  if (
    folded === 'thanksforwatching' ||
    folded === 'thankyouforwatching' ||
    folded === 'thanksforlistening' ||
    folded === 'pleasesubscribe'
  ) {
    return ''
  }
  for (const p of PATTERNS) {
    if (p.test(raw)) return ''
  }
  return raw
}
