import type { Page, T } from '../base.ts'

function lane(t: T, input: string, button: string, name: string) {
  return `<div class="lane">
    <label class="team"><input id="${input}" maxlength="20" autocomplete="off" aria-label="${name}"><i aria-hidden="true"></i></label>
    <button id="${button}" class="score-pad" data-hint="${t('点按 +1', 'Tap +1')}"></button>
  </div>`
}

function markup(t: T) {
  return `
<div class="mast">
  <span class="court" aria-hidden="true"></span><h1>${t('场边记分牌', 'Scoreboard')}</h1>
  <span id="status"></span>
</div>
<section class="console" aria-label="${t('当前比分', 'Current score')}">
  <div class="rail">
    <h2><span>${t('局次', 'Round')}</span> <b id="round"></b></h2>
    <button id="swap"><i aria-hidden="true">⇄</i> ${t('换边', 'Swap sides')}</button>
  </div>
  <div class="field">
    ${lane(t, 'a', 'left', t('左侧队名', 'Left team name'))}
    ${lane(t, 'b', 'right', t('右侧队名', 'Right team name'))}
  </div>
  <div class="strip"><span>${t('最近得分', 'Last points')}</span><div id="rally" role="img"></div></div>
</section>
<div class="actions">
  <button id="undo"><i class="return-arrow" aria-hidden="true"></i> <span></span></button>
  <button id="new"><i class="flag" aria-hidden="true"></i> ${t('结束本局', 'Finish round')}</button>
</div>
<section class="results">
  <div class="results-head"><h2>${t('各局比分', 'Round results')}</h2>
    <button id="show-history" aria-haspopup="dialog">${t('查看全部', 'View all')} <i aria-hidden="true">›</i></button>
  </div>
  <div id="recent"></div>
</section>
<dialog id="log" aria-labelledby="log-title">
  <div class="results-head"><h2 id="log-title">${t('最近十局', 'Last ten rounds')}</h2>
    <button id="close-log" autofocus>${t('关闭', 'Close')}</button>
  </div>
  <div id="history"></div>
</dialog>`
}

const styles = `
:root {
  --ink: #172623;
  --sheet: #f4f3eb;
  --edge: #c3c6bb;
  --screen: #152221;
  --blue: #87d8f2;
  --red: #ff9476;
}
body { background: var(--sheet); color: var(--ink); }
main { max-width: 490px; padding: max(12px,env(safe-area-inset-top)) 14px max(12px,env(safe-area-inset-bottom)); }
main > header, #notice:empty { display: none; }
main > * + * { margin-top: 0; }
section { padding: 0; border-radius: 0; box-shadow: none; background: none; gap: 0; }
button { font-size: 14px; font-weight: 660; line-height: 1.12; }
button, input { -webkit-tap-highlight-color: transparent; }
button:focus-visible, input:focus-visible { outline: 2px solid #dd872b; outline-offset: -3px; }
.mast, .rail, .strip, .results-head, .actions { display: flex; align-items: center; }
.mast { gap: 10px; min-height: 41px; margin-bottom: 12px; }
.mast h1 { font-size: clamp(22px,7.5vw,33px); font-weight: 840; letter-spacing: -.055em; line-height: 1.12; }
.court { position: relative; flex: none; width: 34px; height: 24px; border: 2px solid var(--ink); border-radius: 4px; overflow: hidden;
  background: linear-gradient(90deg,transparent 47%,var(--ink) 47%,var(--ink) 53%,transparent 53%), #c8ed89; }
.court::before, .court::after { content: ''; position: absolute; height: 12px; width: 12px; border: 2px solid var(--ink); border-radius: 50%; top: 2px; }
.court::before { left: -10px; } .court::after { right: -10px; }
#status { margin-left: auto; display: flex; align-items: center; gap: 5px; white-space: nowrap; font: 660 11px/1 system-ui,sans-serif; }
#status::before { content: ''; width: 7px; height: 7px; background: #90978c; border-radius: 50%; }
#status.playing::before { background: #468242; }
.console { display: block; background: var(--screen); color: #f5f5ea; border: 1px solid #0a1514; border-radius: 13px; overflow: hidden; }
.rail, .strip { justify-content: space-between; padding-inline: 14px; background: #283431; }
.rail { min-height: 42px; border-bottom: 1px solid #41504c; }
.rail h2 { display: flex; align-items: center; gap: 8px; }
.rail h2 span, .strip > span { color: #c4cdc4; font-size: 11px; font-weight: 670; text-transform: uppercase; letter-spacing: .07em; }
#round { color: #d6f69b; font: bold 21px/1 ui-monospace,monospace; }
#swap, #show-history, #close-log { min-height: 40px; padding: 2px 4px; color: inherit; background: transparent; border-radius: 4px; }
#swap { font-size: 13px; }
button i { font-family: system-ui,sans-serif; font-style: normal; line-height: 1; }
#swap i { font-size: 19px; vertical-align: -1px; }
.field { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); }
.lane { --lamp: var(--blue); min-width: 0; text-align: center; color: var(--lamp);
  background-image: radial-gradient(#54665b40 .65px,transparent .9px); background-size: 4px 4px; }
.lane + .lane { border-left: 1px solid #3c4945; }
.lane[data-team="1"] { --lamp: var(--red); }
.team { position: relative; display: flex; align-items: center; margin: 0 12px; color: var(--lamp); border-bottom: 1px solid #65776c60; }
.team::before { content: ''; width: 7px; height: 13px; flex: none; background: currentColor; transform: skew(-12deg); }
.team input { min-height: 43px; margin: 0; padding: 4px 5px; color: #f4f5eb; background: transparent; border: 0; border-radius: 2px;
  font-size: clamp(15px,4.5vw,19px); font-weight: 710; text-overflow: ellipsis; }
.team i { flex: none; width: 10px; height: 4px; border-right: 2px solid var(--screen); background: #a6b7b0; transform: rotate(-45deg); pointer-events: none; }
.team i::before { content: ''; position: absolute; left: -4px; border: 2px solid transparent; border-right-color: #a6b7b0; }
.score-pad { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; width: 100%;
  height: clamp(107px,calc(50vh - 132px),265px); color: var(--lamp); background: transparent; border-radius: 0; padding: 8px; }
.score-pad:active { transform: none; background: #ffffff13; }
.score-pad::after { content: attr(data-hint); color: #b6c3bb; text-transform: uppercase; font: 650 11px/1 system-ui,sans-serif; letter-spacing: .08em; }
.digits { display: flex; justify-content: center; gap: 5%; width: 100%; height: clamp(68px,15.5vh,115px); }
.digit { position: relative; flex: 0 1 42%; max-width: 59px; height: 100%; transform: skew(-4deg); }
.segment { position: absolute; inset: 0; background: currentColor; opacity: .075; }
.segment.on { opacity: 1; }
.segment:nth-child(1) { clip-path: polygon(8% 1%,94% 1%,80% 12%,22% 12%); }
.segment:nth-child(2) { clip-path: polygon(97% 3%,97% 44%,88% 49%,77% 44%,77% 15%); }
.segment:nth-child(3) { clip-path: polygon(89% 51%,97% 56%,97% 97%,77% 85%,77% 56%); }
.segment:nth-child(4) { clip-path: polygon(21% 88%,80% 88%,94% 99%,7% 99%); }
.segment:nth-child(5) { clip-path: polygon(3% 56%,12% 51%,23% 56%,23% 85%,3% 97%); }
.segment:nth-child(6) { clip-path: polygon(3% 3%,23% 15%,23% 44%,12% 49%,3% 44%); }
.segment:nth-child(7) { clip-path: polygon(15% 50%,25% 45%,75% 45%,85% 50%,75% 55%,25% 55%); }
.digit-text { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; }
.strip { min-height: 33px; gap: 8px; border-top: 1px solid #41504c; }
.strip > span { font-size: 10px; }
#rally { display: flex; gap: 3px; }
#rally i { width: 11px; height: 7px; background: #56635c; transform: skew(-15deg); }
#rally [data-team="0"] { background: var(--blue); }
#rally [data-team="1"] { background: var(--red); }
.actions { gap: 8px; margin: 10px 0 12px; }
.actions button { min-height: 44px; flex: 1; padding: 7px 4px; border: 1px solid #aeb6a9; border-radius: 7px; color: var(--ink); background: transparent; }
.actions #new { background: #e3e9d9; border-color: #b3c0a5; }
.return-arrow { display: inline-block; position: relative; width: 12px; height: 9px; margin: 0 2px; border: 1.5px solid currentColor; border-left: 0; border-radius: 0 8px 8px 0; }
.return-arrow::before { content: ''; position: absolute; top: -4px; left: 0; width: 5px; height: 5px; border: solid currentColor; border-width: 0 0 1.5px 1.5px; transform: rotate(45deg); }
.flag { display: inline-block; width: 12px; height: 13px; border-left: 1.5px solid currentColor; vertical-align: -2px; }
.flag::after { content: ''; display: block; width: 10px; height: 7px; background: currentColor; clip-path: polygon(0 0,100% 0,75% 50%,100% 100%,0 100%); }
.results { display: block; border-top: 2px solid var(--ink); }
.results-head { justify-content: space-between; gap: 6px; }
.results-head h2 { font-size: 17px; letter-spacing: -.03em; }
#show-history { font-size: 12px; }
#show-history i { font-size: 19px; vertical-align: -1px; }
.result { display: grid; grid-template-columns: 2.5ch minmax(0,1fr) auto minmax(0,1fr); align-items: center; gap: 7px;
  min-height: 35px; padding: 5px 2px; border-top: 1px solid var(--edge); font-size: 13px; }
.ordinal { color: #59665c; font: 600 12px/1 ui-monospace,monospace; }
.result strong { font: 740 15px/1.2 ui-monospace,monospace; white-space: nowrap; }
.result .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.result .name:last-child { text-align: right; }
.legacy { grid-column: 2 / -1; overflow-wrap: anywhere; }
#recent .legacy { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.empty { padding: 9px 0; font-size: 13px; color: #546256; border-top: 1px solid var(--edge); }
#log { width: calc(100% - 24px); max-width: 450px; max-height: 80vh; padding: 0 12px 12px; border: 1px solid var(--ink); border-radius: 10px; background: var(--sheet); color: var(--ink); }
#log::backdrop { background: #0e1b19b8; }
#log .results-head { position: sticky; top: 0; background: var(--sheet); min-height: 50px; }
#log .name { white-space: normal; overflow-wrap: anywhere; }
@media (forced-colors: active) {
  .digits { display: none; }
  .digit-text { position: static; width: auto; height: auto; clip-path: none; overflow: visible; font: bold clamp(42px,17vw,86px)/1 ui-monospace,monospace; }
}
@media (min-width: 320px) and (min-height: 720px) and (max-aspect-ratio: 9/16) {
  main { padding-top: max(3.2vh, env(safe-area-inset-top)); }
  .mast { margin-bottom: 2.6vh; }
  .rail { min-height: 51px; }
  .team input { min-height: 52px; }
  .strip { min-height: 43px; }
  .actions { margin-block: 2.5vh; }
  .actions button { min-height: 6.6vh; }
  .result { min-height: 5.6vh; font-size: 14px; }
}
@media (max-width: 279px) {
  main { padding: 6px; }
  .mast { gap: 5px; margin-bottom: 5px; min-height: 32px; }
  .mast h1 { font-size: 19px; }
  .court { width: 24px; height: 22px; }
  #status { font-size: 10px; }
  .rail, .strip { padding-inline: 7px; }
  .team { margin-inline: 5px; }
  .team input { font-size: 13px; }
  .score-pad { height: 93px; gap: 7px; }
  .digits { height: 55px; }
  #rally { gap: 2px; }
  #rally i { width: 7px; }
  .actions { gap: 4px; margin: 6px 0; }
  .actions button { font-size: 12px; }
  .result { gap: 4px; font-size: 11px; }
}
`

const behavior = String.raw`
// Display settings. Team indices stay the same when players change ends.
const historyLimit = 10
const recentRounds = 2
const recentPoints = 8
const defaultNames = [t('蓝队', 'Blue'), t('红队', 'Red')]
let game = load({ a: defaultNames[0], b: defaultNames[1], points: [], history: [] })
const completed = () => game.completed ?? game.history.length
const teamAt = (side) => game.swapped ? 1 - side : side
const nameKey = (team) => team === 0 ? 'a' : 'b'
const nameOf = (team) => game[nameKey(team)] || defaultNames[team]
const pad = (n) => String(n).padStart(2, '0')

function update(next) {
  if (save(next)) game = next
  draw()
}

function scores() {
  const total = [0, 0]
  for (const team of game.points) total[team]++
  return total
}

// Seven segments, clockwise from the top, with the middle segment last.
const segments = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg']
function displayScore(button, score, name) {
  const digits = [...pad(score)].map(n => {
    const bars = [...'abcdefg'].map(s => '<i class="segment' + (segments[n].includes(s) ? ' on' : '') + '"></i>')
    return '<span class="digit">' + bars.join('') + '</span>'
  })
  button.innerHTML = '<span class="digit-text">' + score + '</span><span class="digits" aria-hidden="true">' + digits.join('') + '</span>'
  button.setAttribute('aria-label', name + ' · ' + score + ' · ' + t('加一分', 'Add one point'))
}

function resultRow(result, index) {
  const number = '<span class="ordinal">' + pad(completed() - index) + '</span>'
  // Older scoreboards stored the entire result as text, including both names.
  if (typeof result === 'string') return '<div class="result">' + number + '<span class="legacy">' + esc(result) + '</span></div>'
  const name = (side) => '<span class="name">' + esc(result.names[side]) + '</span>'
  return '<div class="result">' + number + name(0) + '<strong>' + esc(result.scores.join(' – ')) + '</strong>' + name(1) + '</div>'
}

function draw() {
  const total = scores()
  const playing = game.points.length > 0
  $('round').textContent = pad(completed() + 1)
  $('status').textContent = playing ? t('比赛中', 'In play') : t('待开局', 'Ready')
  $('status').classList.toggle('playing', playing)
  for (const [side, id] of ['left', 'right'].entries()) {
    const team = teamAt(side)
    const button = $(id)
    button.parentElement.dataset.team = team
    $(nameKey(side)).value = nameOf(team)
    displayScore(button, total[team], nameOf(team))
  }
  const tail = game.points.slice(-recentPoints)
  $('rally').innerHTML = Array.from({ length: recentPoints }, (_, i) =>
    i < tail.length ? '<i data-team="' + esc(tail[i]) + '"></i>' : '<i></i>'
  ).join('')
  $('rally').setAttribute('aria-label', tail.map(nameOf).join(', ') || t('暂无得分', 'No points yet'))
  $('undo').disabled = !playing && !game.previousRound
  $('undo').querySelector('span').textContent = !playing && game.previousRound ? t('恢复上局', 'Reopen round') : t('撤销', 'Undo')
  $('new').disabled = !playing
  const rows = game.history.map(resultRow)
  $('show-history').disabled = !rows.length
  $('recent').innerHTML = rows.slice(0, recentRounds).join('') || '<p class="empty">' + t('本局结束后，比分会记在这里。', 'Finished rounds appear here.') + '</p>'
  $('history').innerHTML = rows.join('')
}

for (const [side, id] of ['left', 'right'].entries()) {
  on(id, () => update({ ...game, points: [...game.points, teamAt(side)] }))
  const input = $(nameKey(side))
  input.onchange = () => {
    const team = teamAt(side)
    update({ ...game, [nameKey(team)]: input.value.trim() || nameOf(team) })
  }
  input.onkeydown = (event) => {
    if (event.isComposing) return
    if (event.key === 'Escape') input.value = nameOf(teamAt(side))
    if (event.key === 'Enter' || event.key === 'Escape') input.blur()
  }
}
on('swap', () => update({ ...game, swapped: !game.swapped }))
on('new', () => {
  const result = { names: [nameOf(0), nameOf(1)], scores: scores() }
  const history = [result, ...game.history]
  update({ ...game, completed: completed() + 1, history: history.slice(0, historyLimit), points: [],
    previousRound: { points: game.points, dropped: history.slice(historyLimit) } })
})
on('undo', () => {
  if (game.points.length) return update({ ...game, points: game.points.slice(0, -1) })
  const previous = game.previousRound
  if (previous) update({ ...game, points: previous.points, history: game.history.slice(1).concat(previous.dropped),
    completed: completed() - 1, previousRound: null })
})
on('show-history', () => $('log').showModal())
on('close-log', () => $('log').close())
draw()
`

export const score = (t: T): Page => ({
  html: markup(t),
  css: styles,
  js: behavior,
  test: "const n=Number(document.querySelector('#left').textContent);pocketTest.click('#left');pocketTest.expectText('#left',String(n+1));pocketTest.click('#undo')",
})
