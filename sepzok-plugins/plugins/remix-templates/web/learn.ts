import { memory } from './apps/memory.ts'
import { reading } from './apps/reading.ts'
import type { Page, T } from './base.ts'
export const learnPages: Record<string, (t: T) => Page> = {
  memory,
  cards: (t) => ({
    html: `<section><div class="between"><b id="progress"></b><span id="label"></span></div>
      <button id="flip"></button><div class="row"><button id="again">${t('再练一次', 'Again')}</button><button id="got" class="primary">${t('记住了', 'Got it')}</button></div>
      <button id="remove">${t('删除当前卡片', 'Remove card')}</button></section>
      <section><form id="form"><input maxlength="100" id="front" required placeholder="${t('问题', 'Question')}"><input maxlength="120" id="back" required placeholder="${t('答案', 'Answer')}"><button>${t('添加卡片', 'Add card')}</button></form></section>`,
    css: `#flip{padding:20px;min-height:180px;font-size:26px;box-shadow:0 5px 0 #d5dbf0;border:2px solid #bbc2ef;margin-bottom:12px}
      #flip:after{content:'${t('点击翻面', 'Tap to flip')}';display:block;font-size:13px;margin-top:15px;font-weight:400}`,
    js: String.raw`
const deck = load(
  t(
    [
      ['海洋', 'ocean'],
      ['灯塔', 'lighthouse'],
      ['潮汐', 'tide'],
    ],
    [
      ['Bonjour', 'Hello'],
      ['Merci', 'Thank you'],
      ['La mer', 'The sea'],
    ],
  ),
)
let side = 0
function draw() {
  const active = deck[0]
  $('progress').textContent =
    deck.filter((c) => c[2]).length + ' / ' + deck.length + t(' 已掌握', ' learned')
  $('label').textContent = side ? t('答案', 'Answer') : t('问题', 'Question')
  $('flip').textContent = active ? active[side] : t('先添加一张卡片', 'Add a card below')
  for (const id of ['flip', 'again', 'got', 'remove']) $(id).disabled = !active
}
function mark(known) {
  const card = deck.shift()
  card[2] = known
  if (known) deck.push(card)
  else deck.splice(1, 0, card)
  const next = deck.findIndex((c) => !c[2])
  if (next > 0) deck.unshift(...deck.splice(next, 1))
  side = 0
  save(deck)
  draw()
}
on('flip', () => {
  side = 1 - side
  draw()
})
on('again', () => mark(false))
on('got', () => mark(true))
on('remove', () => {
  deck.shift()
  side = 0
  save(deck)
  draw()
})
submit('form', () => {
  const front = $('front').value.trim(),
    back = $('back').value.trim()
  if (!front || !back) return
  deck.unshift([front, back, false])
  side = 0
  $('form').reset()
  save(deck)
  draw()
})
draw()
`,
    test: "pocketTest.fill('#front','Q');pocketTest.fill('#back','A');pocketTest.click('#form button');pocketTest.click('#flip');pocketTest.expectText('#flip','A');pocketTest.click('#remove')",
  }),
  math: (t) => ({
    html: `<section><div class="between"><b id="round"></b><small id="best"></small></div><div id="progress"></div>
    <div id="question" class="big hero center"></div><div id="keys"></div><div id="review" role="status"></div>
    <button id="restart">${t('再来一轮', 'Start over')}</button></section>`,
    css: `#question{border-radius:20px;padding:36px 0;letter-spacing:0}#keys{display:grid;grid-template-columns:1fr 1fr;gap:12px}
      #keys button{min-height:82px;font-size:28px}#review{font-weight:600;white-space:pre-line}`,
    js: String.raw`
const rounds = 10
let best = load(0),
  n,
  missed
function next() {
  $('round').textContent = n + ' / ' + rounds
  $('progress').innerHTML = bar((n / rounds) * 100)
  $('best').textContent = t('最高分 ', 'Best ') + best
  $('keys').innerHTML = ''
  if (n === rounds) {
    const score = n - missed.length
    if (score > best) {
      best = score
      save(best)
      $('best').textContent = t('最高分 ', 'Best ') + best
    }
    $('question').textContent = score + ' / ' + n
    $('review').textContent = missed.length
      ? t('再练一练', 'Review') + '\n' + missed.join('\n')
      : t('全对', 'Perfect')
    return
  }
  const factor = () => 2 + Math.floor(Math.random() * 8)
  const a = factor(),
    b = factor(),
    answer = a * b
  const question = a + ' × ' + b
  $('question').textContent = question
  const choices = new Set([answer])
  const alternatives = [-3, -2, -1, 1, 2, 3, 4, 5, 6]
  for (let i = 0; i < 3; i++) {
    const j = Math.floor(Math.random() * alternatives.length)
    choices.add(answer + alternatives.splice(j, 1)[0])
  }
  for (const value of [...choices].sort((x, y) => x - y)) {
    const button = document.createElement('button')
    button.textContent = value
    button.onclick = () => {
      if (value !== answer) missed.push(question + ' = ' + answer)
      $('review').textContent =
        (value === answer ? t('答对了 · ', 'Correct · ') : t('再想想 · ', 'Review · ')) +
        question +
        ' = ' +
        answer
      n++
      next()
    }
    $('keys').append(button)
  }
}
function start() {
  n = 0
  missed = []
  $('review').textContent = ''
  next()
}
on('restart', start)
start()
`,
    test: "pocketTest.click('#restart');pocketTest.click('#keys button');pocketTest.expectText('#round','1 / 10')",
  }),
  reading,
}
