/**
 * Build chat_completions payload for 随身办.
 * Leading system text must stay byte-stable. Persona / notes / probes go
 * in a status system row immediately before the last user turn.
 */
import { stripActBlocks } from './act.js'

export function completedHistory(messages) {
  return (messages || []).filter((m) => {
    if (!m || (m.role !== 'user' && m.role !== 'assistant')) return false
    if (m.seed || m.streaming) return false
    if (m.kind === 'receipt' || m.kind === 'status') return false
    return true
  })
}

export function buildLlmMessages(opts) {
  const o = opts || {}
  const fixed = String(o.fixedSystem || '')
  const userText = String(o.userText || '').trim()
  const out = [{ role: 'system', content: fixed }]
  const hist = completedHistory(o.messages).slice(-16)
  const last = hist[hist.length - 1]
  const alreadyHasUser = last && last.role === 'user' && String(last.content || '').trim() === userText
  hist.forEach((m) => {
    if (alreadyHasUser && m === last) return
    out.push({ role: m.role, content: stripActBlocks(m.content) })
  })
  const status = String(o.status || '').trim()
  if (o.extraSystem) out.push({ role: 'system', content: String(o.extraSystem) })
  if (status) out.push({ role: 'system', content: status })
  out.push({ role: 'user', content: userText })
  return out
}
