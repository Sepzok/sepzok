// Loaded with the official example. A reply never overwrites a user's work.
function bindDailyAI(readInput, instruction, english = false) {
  const button = document.getElementById('ask-ai')
  const answer = document.getElementById('ai-answer')
  let revision = 0
  button.addEventListener('click', async () => {
    if (button.disabled) return
    const input = readInput()
    if (!input) {
      answer.textContent = english ? 'Write a sentence first.' : '请先填写内容'
      return
    }
    const current = ++revision
    button.disabled = true
    answer.textContent = english ? 'Thinking…' : '正在生成…'
    try {
      const result = await window.sepzok.ai.chat({ messages: [
        { role: 'system', content: instruction },
        { role: 'user', content: input },
      ] })
      const data = result?.result?.data ?? result?.data ?? result
      const text = data?.choices?.[0]?.message?.content
      if (typeof text !== 'string' || !text.trim()) throw new Error('empty')
      if (revision === current) answer.textContent = text.trim()
    } catch {
      if (revision === current) answer.textContent = english ? 'No reply. Try again.' : '没有收到回复，请重试'
    } finally {
      button.disabled = false
    }
  })
  return () => {
    revision++
    answer.textContent = ''
  }
}
