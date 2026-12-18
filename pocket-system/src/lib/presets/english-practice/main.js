const el = id => document.getElementById(id)
const questions = [
  'What do you usually do after work?',
  'How would you order your favourite drink?',
  'What made you smile today?',
  'How would you ask for directions to the station?',
  'What are you looking forward to this week?',
]
let index = new Date().getDay() % questions.length
const key = 'english-practice-entries'
const resetAnswer = bindDailyAI(() => el('entry').value.trim(),
  '你是英语陪练。用中文解释这句话中最重要的一处问题，给出自然的英文说法，再用英语追问一句。若原句正确请明确说明。')
el('entry').addEventListener('input', resetAnswer)
el('question').textContent = questions[index]
el('next').onclick = () => {
  if (el('entry').value.trim() && !confirm('放弃未保存的回答并换题？')) return
  index = (index + 1) % questions.length
  el('question').textContent = questions[index]
  el('entry').value = ''
  resetAnswer()
}
function entries() {
  return JSON.parse(localStorage.getItem(key) ?? '[]')
}
function display() {
  const history = el('history')
  history.textContent = ''
  try {
    for (const [i, item] of entries().entries()) {
      const card = document.createElement('article')
      const question = document.createElement('strong')
      question.textContent = item.question
      const answer = document.createElement('p')
      answer.textContent = item.answer
      const remove = document.createElement('button')
      remove.textContent = '删除'
      remove.onclick = () => {
        try {
          const list = entries()
          if (list[i]?.id !== item.id) return display()
          list.splice(i, 1)
          localStorage.setItem(key, JSON.stringify(list))
          display()
        } catch { alert('删除失败，请重试') }
      }
      card.append(question, answer, remove)
      history.append(card)
    }
    if (!history.childElementCount) history.textContent = '保存后可在这里复习。'
  } catch { history.textContent = '无法读取练习记录' }
}
el('save').onclick = () => {
  const answer = el('entry').value.trim()
  if (!answer) return el('entry').focus()
  try {
    const list = entries()
    list.unshift({ id: Date.now(), question: questions[index], answer })
    localStorage.setItem(key, JSON.stringify(list))
    el('entry').value = ''
    resetAnswer()
    display()
  } catch { alert('保存失败，请重试') }
}
display()
