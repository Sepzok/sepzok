/**
 * Official template: shensui-ban (随身办)
 * Phone-native personal assistant. Host LLM + Sepzok skills.
 * storage: pocket-shensui-ban-
 * API: sepzok.ai / remind / alert / web / speech / share / listPreview
 */
import { parseActBlocks, stripActBlocks } from './act.js'
import { argsForSkill, inferDirectAct } from './direct.js'
import { createListenHold } from './listen-hold.js'
import { buildLlmMessages } from './llm-messages.js'
import { probeSkills, publishHomeLine, runSkill, shareText, skillStatusLines } from './skills.js'

const PREFIX = 'pocket-shensui-ban-'
const KEYS = {
  profile: PREFIX + 'profile',
  messages: PREFIX + 'messages',
  notes: PREFIX + 'notes',
  log: PREFIX + 'log',
  enabled: PREFIX + 'enabled',
}
const SKILL_STATUS_MARK = '随身办·本事状态'
const PERSONAS = {
  brisk: '说话短、直接，先说能办的。',
  warm: '说话温和，先确认再动手。',
  formal: '说话克制、完整，不卖萌。',
}
const FIXED_SYSTEM =
  '你是随身办，用户手机里的私人助手，跑在随造轻应用里。' +
  '你会办事，不只聊天。要动手时，在回复里写一个或多个动作标签，标签外写给人看的话：\n' +
  '<act skill="remind">{"inMinutes":30,"title":"开会"}</act>\n' +
  '<act skill="alert">{"inMinutes":5,"title":"该走了"}</act>\n' +
  '<act skill="note">{"text":"记住的内容"}</act>\n' +
  '<act skill="search">{"query":"关键词"}</act>\n' +
  '<act skill="speak">{"text":"要朗读的句子"}</act>\n' +
  '规则：一次可多个 act；JSON 必须合法；不要假装已经办成；' +
  '不会的事诚实说，请用户到「本事」打开对应能力；' +
  '不要提命令行或电脑网关，除非用户主动问；用中文，短句。'

const SKILL_META = [
  { id: 'remind', name: '提醒', desc: '到点托盘通知，可留在通知栏直到划掉。' },
  { id: 'alert', name: '唤起', desc: '全屏叫醒。后台须系统权限。' },
  { id: 'note', name: '记下', desc: '写进本机记事，不进云。' },
  { id: 'search', name: '搜索', desc: '联网搜；须登录并授权 sepzok-web。' },
  { id: 'speak', name: '朗读', desc: '把一段话读出来。' },
]

function byId(id) {
  return document.getElementById(id)
}

let toastTimer = null
function toast(msg, kind) {
  const el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.toggle('is-on', Boolean(msg))
  el.classList.toggle('is-err', kind === 'error')
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) {
    toastTimer = setTimeout(() => {
      el.classList.remove('is-on', 'is-err')
      el.hidden = true
    }, 2400)
  }
}

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch {
    toast('本地数据读取失败', 'error')
    return fallback
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    toast('本地保存失败，空间可能已满', 'error')
    return false
  }
}

function installKeyboardAssist() {
  if (window.__sepzokLayoutAssistInjected) return
  window.__sepzokLayoutAssistInjected = true
  const root = document.documentElement
  const apply = () => {
    const vv = window.visualViewport
    if (!vv) {
      root.style.setProperty('--vvh', window.innerHeight + 'px')
      return
    }
    root.style.setProperty('--vvh', vv.height + 'px')
  }
  apply()
  window.visualViewport?.addEventListener('resize', apply)
  window.visualViewport?.addEventListener('scroll', apply)
  window.addEventListener('resize', apply)
}

/** @type {{ name: string, persona: string }} */
let profile = { name: '随身', persona: 'brisk' }
/** @type {{ role: string, content: string, kind?: string, seed?: boolean }[]} */
let messages = []
/** @type {{ id: string, text: string, at: number }[]} */
let notes = []
/** @type {{ id: string, skill: string, summary: string, at: number, ok: boolean }[]} */
let activity = []
/** @type {Record<string, boolean>} */
let enabled = { remind: true, alert: true, note: true, search: true, speak: true }
let probes = probeSkills()
let tab = 'do'
/** @type {{ cancel: function } | null} */
let streamHandle = null
let talkGen = 0
const listenHold = createListenHold()

function persistAll() {
  saveJSON(KEYS.profile, profile)
  saveJSON(
    KEYS.messages,
    messages.filter((m) => !m.seed && !m.streaming && m.kind !== 'status'),
  )
  saveJSON(KEYS.notes, notes)
  saveJSON(KEYS.log, activity.slice(0, 80))
  saveJSON(KEYS.enabled, enabled)
}

function setBar(sub, kind) {
  byId('bar-title').textContent = profile.name
  byId('bar-sub').textContent = sub || '准备好了'
  byId('bar-sub').dataset.kind = kind || ''
}

function showBanner(msg) {
  const el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}

function renderThread() {
  const root = byId('thread')
  root.innerHTML = ''
  if (!messages.length) {
    const empty = document.createElement('p')
    empty.className = 'bubble is-sys'
    empty.textContent = '说一件要办的事。点下面的本事也可以直接动手，不必等模型。'
    root.appendChild(empty)
    return
  }
  for (const m of messages) {
    if (m.kind === 'status') continue
    if (m.kind === 'receipt') {
      const card = document.createElement('article')
      card.className = 'receipt' + (m.ok === false ? ' is-err' : '')
      const k = document.createElement('p')
      k.className = 'receipt-kicker'
      k.textContent = m.ok === false ? '办理失败' : '已办'
      const t = document.createElement('p')
      t.className = 'receipt-title'
      t.textContent = m.content
      card.appendChild(k)
      card.appendChild(t)
      if (m.detail) {
        const d = document.createElement('p')
        d.className = 'receipt-detail'
        d.textContent = m.detail
        card.appendChild(d)
      }
      if (m.results && m.results.length) {
        m.results.forEach((r) => {
          const a = document.createElement(r.url ? 'a' : 'p')
          a.className = 'receipt-detail'
          a.textContent = r.title
          if (r.url) {
            a.href = r.url
            a.target = '_blank'
            a.rel = 'noopener noreferrer'
          }
          card.appendChild(a)
        })
      }
      if (m.shareText || m.audioUrl) {
        const row = document.createElement('div')
        row.className = 'receipt-actions'
        if (m.audioUrl) {
          const play = document.createElement('button')
          play.type = 'button'
          play.className = 'btn btn-ghost btn-sm'
          play.textContent = '播放'
          play.addEventListener('click', () => {
            playSpoken(m.audioUrl).catch((e) => {
              toast(e instanceof Error ? e.message : '播放失败', 'error')
            })
          })
          row.appendChild(play)
        }
        if (m.shareText) {
          const btn = document.createElement('button')
          btn.type = 'button'
          btn.className = 'btn btn-ghost btn-sm'
          btn.textContent = '分享这段'
          btn.addEventListener('click', () => {
            shareText(m.shareText, profile.name).then(() => toast('已交给系统分享')).catch((e) => {
              toast(e instanceof Error ? e.message : '分享失败', 'error')
            })
          })
          row.appendChild(btn)
        }
        card.appendChild(row)
      }
      root.appendChild(card)
      continue
    }
    const el = document.createElement('div')
    el.className = 'bubble' + (m.role === 'user' ? ' is-self' : m.role === 'system' ? ' is-sys' : '')
    el.textContent = m.content
    root.appendChild(el)
  }
  root.scrollTop = root.scrollHeight
}

function renderQuick() {
  const box = byId('quick')
  box.innerHTML = ''
  const chips = [
    { id: 'remind', label: '十分钟后提醒我' },
    { id: 'note', label: '记下刚才的事' },
    { id: 'search', label: '帮我搜一下' },
  ].filter((c) => enabled[c.id] !== false)
  if (!chips.length) {
    box.hidden = true
    return
  }
  box.hidden = false
  chips.forEach((c) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'chip'
    b.textContent = c.label
    b.addEventListener('click', () => {
      void runDirect(c.id, c.label)
    })
    box.appendChild(b)
  })
}

function renderSkills() {
  probes = probeSkills()
  const ul = byId('skill-list')
  ul.innerHTML = ''
  SKILL_META.forEach((s) => {
    const ready =
      s.id === 'remind' ? probes.remind :
      s.id === 'alert' ? probes.alert :
      s.id === 'note' ? true :
      s.id === 'search' ? probes.search :
      s.id === 'speak' ? probes.speak : false
    const li = document.createElement('li')
    li.className = 'skill-row'
    const text = document.createElement('div')
    const name = document.createElement('p')
    name.className = 'skill-name'
    name.textContent = s.name
    const desc = document.createElement('p')
    desc.className = 'skill-desc'
    desc.textContent = (ready ? '' : '现在不可用。') + s.desc
    text.appendChild(name)
    text.appendChild(desc)
    const actions = document.createElement('div')
    actions.className = 'skill-actions'
    const use = document.createElement('button')
    use.type = 'button'
    use.className = 'btn btn-ghost btn-sm'
    use.textContent = '用'
    use.disabled = !ready || enabled[s.id] === false
    use.addEventListener('click', () => {
      void runDirect(s.id, String(byId('input').value || '').trim())
    })
    const tog = document.createElement('button')
    tog.type = 'button'
    tog.className = 'toggle' + (enabled[s.id] !== false ? ' is-on' : '')
    tog.textContent = enabled[s.id] !== false ? '开' : '关'
    tog.setAttribute('aria-pressed', enabled[s.id] !== false ? 'true' : 'false')
    tog.addEventListener('click', () => {
      enabled[s.id] = enabled[s.id] === false
      persistAll()
      renderSkills()
      renderQuick()
    })
    actions.appendChild(use)
    actions.appendChild(tog)
    li.appendChild(text)
    li.appendChild(actions)
    ul.appendChild(li)
  })
}

function renderNotes() {
  const ul = byId('note-list')
  const empty = byId('notes-empty')
  ul.innerHTML = ''
  empty.hidden = notes.length > 0
  notes.slice().reverse().forEach((n) => {
    const li = document.createElement('li')
    li.className = 'note-row'
    const p = document.createElement('p')
    p.textContent = n.text
    li.appendChild(p)
    ul.appendChild(li)
  })
  const log = byId('log-list')
  const logEmpty = byId('log-empty')
  log.innerHTML = ''
  logEmpty.hidden = activity.length > 0
  activity.slice(0, 40).forEach((row) => {
    const li = document.createElement('li')
    li.className = 'log-row'
    const p = document.createElement('p')
    p.textContent = (row.ok ? '' : '未成 · ') + row.summary
    li.appendChild(p)
    log.appendChild(li)
  })
}

function paintPersonas(rootId, selected) {
  const root = byId(rootId)
  if (!root) return
  root.innerHTML = ''
  ;[
    ['brisk', '利落'],
    ['warm', '温和'],
    ['formal', '正经'],
  ].forEach(([id, label]) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'chip' + (selected === id ? ' is-on' : '')
    b.dataset.persona = id
    b.setAttribute('aria-pressed', selected === id ? 'true' : 'false')
    b.textContent = label
    b.addEventListener('click', () => {
      root.querySelectorAll('.chip').forEach((el) => {
        el.classList.toggle('is-on', el === b)
        el.setAttribute('aria-pressed', el === b ? 'true' : 'false')
      })
    })
    root.appendChild(b)
  })
}

function personaOf(rootId) {
  const on = byId(rootId).querySelector('.chip.is-on')
  return (on && on.dataset.persona) || 'brisk'
}

function renderMe() {
  byId('me-name').textContent = profile.name
  byId('me-nick').value = profile.name
  byId('me-stat').textContent =
    (probes.chat ? '对话已接通' : '对话未授权') +
    ' · 记下 ' + notes.length + ' 条'
  paintPersonas('me-personas', profile.persona)
}

function setTab(next) {
  tab = next
  ;['do', 'skills', 'notes', 'me'].forEach((id) => {
    byId('tab-' + id).hidden = id !== next
  })
  document.querySelectorAll('.dock-btn').forEach((btn) => {
    btn.classList.toggle('is-on', btn.dataset.tab === next)
  })
  if (next === 'skills') renderSkills()
  if (next === 'notes') renderNotes()
  if (next === 'me') renderMe()
}

function turnStatus() {
  const remembered = notes.slice(-8).map((n) => n.text).join('\n')
  return (
    '说话方式：' +
    (PERSONAS[profile.persona] || PERSONAS.brisk) +
    '\n' +
    SKILL_STATUS_MARK +
    '\n' +
    skillStatusLines(probes) +
    '\n已打开：' +
    Object.keys(enabled).filter((k) => enabled[k] !== false).join('、') +
    (remembered ? '\n已记下：\n' + remembered : '')
  )
}

function lastPlain(role) {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (m.role === role && !m.seed && !m.streaming && m.kind !== 'receipt') {
      return String(m.content || '').trim()
    }
  }
  return ''
}

async function runDirect(skill, hint) {
  probes = probeSkills()
  if (enabled[skill] === false) {
    toast('这项本事已关掉，到「本事」打开后再用。', 'error')
    return
  }
  const typed = String(byId('input').value || '').trim()
  const fallback =
    typed ||
    (skill === 'speak' ? lastPlain('assistant') : '') ||
    lastPlain('user') ||
    lastPlain('assistant')
  const args = argsForSkill(skill, hint, fallback)
  if (skill === 'search' && !args.query) {
    toast('先写下要搜的词', 'error')
    return
  }
  if (skill === 'note' && !args.text) {
    toast('先写下要记的内容', 'error')
    return
  }
  if (skill === 'speak' && !args.text) {
    toast('先写下要读的句子', 'error')
    return
  }
  const label = String(hint || typed || SKILL_META.find((s) => s.id === skill)?.name || skill).trim()
  messages.push({ role: 'user', content: label })
  persistAll()
  renderThread()
  await executeActs([{ skill, args }])
  setTab('do')
}

function pushReceipt(result, skill) {
  const row = {
    role: 'assistant',
    kind: 'receipt',
    content: result.summary || skill,
    detail: result.detail || '',
    results: result.results,
    shareText: skill === 'note' ? result.detail : '',
    audioUrl: result.audioUrl || '',
    ok: result.ok !== false,
  }
  messages.push(row)
  activity.unshift({
    id: String(Date.now()),
    skill,
    summary: result.summary || skill,
    at: Date.now(),
    ok: result.ok !== false,
  })
  persistAll()
  renderThread()
  renderNotes()
  void publishHomeLine(result.summary || profile.name)
}

async function executeActs(acts, stillOn) {
  const extras = []
  for (const act of acts) {
    if (stillOn && !stillOn()) return extras
    if (enabled[act.skill] === false) {
      pushReceipt({ ok: false, summary: act.skill + ' 已在本事里关掉', detail: '到「本事」打开后再说。' }, act.skill)
      continue
    }
    if (act.error) {
      pushReceipt({ ok: false, summary: act.error }, act.skill)
      continue
    }
    try {
      const result = await runSkill(act.skill, act.args, {
        saveNote(text) {
          notes.push({ id: String(Date.now()), text, at: Date.now() })
        },
      })
      if (stillOn && !stillOn()) return extras
      pushReceipt(result, act.skill)
      if (act.skill === 'search' && result.results && result.results.length) {
        extras.push(
          '搜索「' +
            (act.args.query || '') +
            '」的结果：\n' +
            result.results.map((r) => r.title + (r.snippet ? ' — ' + r.snippet : '')).join('\n'),
        )
      }
    } catch (err) {
      if (stillOn && !stillOn()) return extras
      pushReceipt(
        { ok: false, summary: err instanceof Error ? err.message : String(err) },
        act.skill,
      )
    }
  }
  return extras
}

function playSpoken(url) {
  const src = String(url || '')
  if (!src) return Promise.reject(new Error('没有可播放的语音'))
  return new Audio(src).play()
}

function hasStream() {
  return Boolean(probes.stream)
}

function hasChat() {
  return Boolean(probes.chat)
}

function setBusy(on) {
  byId('btn-send').disabled = on
  byId('btn-hold').disabled = on
  byId('btn-cancel').hidden = !on
  byId('input').disabled = on
}

function dropInFlight() {
  talkGen += 1
  if (streamHandle && typeof streamHandle.cancel === 'function') streamHandle.cancel()
  streamHandle = null
  messages = messages.filter((m) => !m.streaming)
  setBusy(false)
}

async function talk(userText, followExtra) {
  const text = String(userText || '').trim()
  if (!text) return
  probes = probeSkills()
  const priorUser = lastPlain('user')
  const priorAsst = lastPlain('assistant')
  if (!followExtra) {
    messages.push({ role: 'user', content: text })
    persistAll()
    renderThread()
  }
  if (!hasChat()) {
    const direct = inferDirectAct(text, priorUser || priorAsst)
    if (direct && enabled[direct.skill] !== false) {
      showBanner('')
      await executeActs([direct])
      return
    }
    if (!followExtra && messages[messages.length - 1] && messages[messages.length - 1].role === 'user') {
      messages.pop()
    }
    persistAll()
    renderThread()
    showBanner('现在还不能对话。打开设置，配对网关并授权 sepzok-llm。本事仍可单独用。')
    setBar('对话未授权', 'error')
    return
  }
  showBanner('')
  const myTalk = ++talkGen
  const stillOn = () => myTalk === talkGen
  setBusy(true)
  setBar('正在办…', 'busy')
  const assistant = { role: 'assistant', content: '', streaming: true }
  messages.push(assistant)
  renderThread()

  const payload = buildLlmMessages({
    fixedSystem: FIXED_SYSTEM,
    messages,
    userText: followExtra ? '请根据本事结果，用两三句回答用户。' : text,
    extraSystem: followExtra,
    status: turnStatus(),
  })

  const onDelta = (chunk) => {
    if (!stillOn()) return
    assistant.content += String(chunk || '')
    renderThread()
  }
  const finish = async (full) => {
    if (!stillOn()) return
    const raw = String(full || assistant.content || '')
    assistant.content = stripActBlocks(raw).trim() || '办完了。'
    delete assistant.streaming
    persistAll()
    renderThread()
    const acts = parseActBlocks(raw)
    const extras = acts.length ? await executeActs(acts, stillOn) : []
    if (!stillOn()) return
    setBusy(false)
    streamHandle = null
    setBar('准备好了')
    if (extras.length && !followExtra) {
      await talk(text, extras.join('\n\n'))
    }
  }
  const fail = (err) => {
    if (!stillOn()) return
    assistant.content = ''
    messages = messages.filter((m) => m !== assistant)
    persistAll()
    renderThread()
    setBusy(false)
    streamHandle = null
    const msg = err instanceof Error ? err.message : String(err || '对话失败')
    toast(msg, 'error')
    setBar('连接失败', 'error')
  }

  try {
    if (hasStream()) {
      streamHandle = sepzok.ai.chatStream({
        messages: payload,
        onDelta,
        onDone: (p) => { void finish((p && p.text) || assistant.content) },
        onError: (e) => fail(new Error(e)),
      })
      return
    }
    const res = await sepzok.ai.chat({ messages: payload })
    const full = String((res && (res.text || res.content)) || '')
    assistant.content = full
    await finish(full)
  } catch (err) {
    fail(err)
  }
}

function resetHoldBtn() {
  const btn = byId('btn-hold')
  btn.classList.remove('is-recording')
  btn.textContent = '按住说话'
}

async function finishListen(handle) {
  resetHoldBtn()
  if (!handle) return
  try {
    let text = ''
    if (typeof handle.stop === 'function') {
      const stopped = await handle.stop()
      if (stopped && stopped.text) {
        text = String(stopped.text).trim()
      } else if (stopped && stopped.audioBase64 && typeof sepzok.speech.recognize === 'function') {
        const rec = await sepzok.speech.recognize(stopped)
        text = String((rec && rec.text) || rec || '').trim()
      }
    } else if (typeof handle.cancel === 'function') {
      handle.cancel()
    }
    if (text) {
      byId('input').value = text
      void talk(text)
    } else {
      toast('听写未识别，请再说一次', 'error')
    }
  } catch (err) {
    toast(err instanceof Error ? err.message : '识别失败', 'error')
  }
}

async function startHold() {
  probes = probeSkills()
  const btn = byId('btn-hold')
  if (!probes.listen && !probes.record) {
    toast('当前无语音识别。请授权 sepzok-speech。', 'error')
    return
  }
  const myGen = listenHold.begin()
  btn.classList.add('is-recording')
  btn.textContent = '松开结束'
  try {
    let session
    if (typeof sepzok.speech.listen === 'function') {
      session = await sepzok.speech.listen({
        onPartial(t) {
          const live = String(t || '').trim()
          if (live) btn.textContent = live
        },
      })
    } else {
      session = await sepzok.speech.record()
    }
    const pending = listenHold.attach(session, myGen)
    if (pending === 'dropped') {
      resetHoldBtn()
      return
    }
    if (pending) await finishListen(pending)
  } catch (err) {
    resetHoldBtn()
    toast(err instanceof Error ? err.message : '开麦失败', 'error')
  }
}

async function stopHold() {
  resetHoldBtn()
  const session = listenHold.requestStop()
  if (session) await finishListen(session)
}

function showSetup(on) {
  byId('setup-stage').hidden = !on
  byId('main-stage').hidden = on
}

function boot() {
  installKeyboardAssist()
  profile = Object.assign({ name: '随身', persona: 'brisk' }, loadJSON(KEYS.profile, {}))
  messages = loadJSON(KEYS.messages, [])
  notes = loadJSON(KEYS.notes, [])
  activity = loadJSON(KEYS.log, [])
  enabled = Object.assign(enabled, loadJSON(KEYS.enabled, {}))
  probes = probeSkills()

  const first = !loadJSON(KEYS.profile, null)
  showSetup(first)
  if (!first) {
    setBar(probes.chat ? '准备好了' : '对话未授权')
    if (!probes.chat) showBanner('配对网关并授权 sepzok-llm 后才能对话。本事可先单独用。')
  }

  paintPersonas('setup-personas', profile.persona)
  byId('setup-name').value = profile.name
  renderThread()
  renderQuick()
  renderSkills()
  renderNotes()
  renderMe()
  void publishHomeLine(activity[0] ? activity[0].summary : '开口就能办')

  byId('btn-setup').addEventListener('click', () => {
    profile.name = String(byId('setup-name').value || '随身').trim() || '随身'
    profile.persona = personaOf('setup-personas')
    persistAll()
    showSetup(false)
    setBar(probes.chat ? '准备好了' : '对话未授权')
    renderMe()
  })

  document.querySelectorAll('.dock-btn').forEach((btn) => {
    btn.addEventListener('click', () => setTab(btn.dataset.tab))
  })

  byId('form').addEventListener('submit', (e) => {
    e.preventDefault()
    const text = String(byId('input').value || '').trim()
    byId('input').value = ''
    void talk(text)
  })
  byId('btn-cancel').addEventListener('click', () => {
    dropInFlight()
    persistAll()
    renderThread()
    setBar('已停下')
  })
  byId('btn-new').addEventListener('click', () => {
    dropInFlight()
    messages = []
    persistAll()
    renderThread()
    toast('已新开一场')
  })
  byId('btn-clear-notes').addEventListener('click', () => {
    notes = []
    persistAll()
    renderNotes()
    void publishHomeLine(activity[0] ? activity[0].summary : '')
  })
  byId('btn-save-me').addEventListener('click', () => {
    profile.name = String(byId('me-nick').value || '随身').trim() || '随身'
    profile.persona = personaOf('me-personas')
    persistAll()
    setBar()
    renderMe()
    toast('已保存')
  })
  byId('btn-share-notes').addEventListener('click', () => {
    const text = notes.map((n) => n.text).join('\n')
    if (!text) {
      toast('还没有记下的事', 'error')
      return
    }
    shareText(text, profile.name + '的记下').then(() => toast('已交给系统分享')).catch((e) => {
      toast(e instanceof Error ? e.message : '分享失败', 'error')
    })
  })

  const hold = byId('btn-hold')
  hold.addEventListener('pointerdown', (e) => {
    e.preventDefault()
    try { hold.setPointerCapture(e.pointerId) } catch { /* ignore */ }
    void startHold()
  })
  hold.addEventListener('pointerup', () => { void stopHold() })
  hold.addEventListener('pointercancel', () => {
    listenHold.requestCancel()
    resetHoldBtn()
  })

  if (typeof sepzok !== 'undefined' && sepzok.share && typeof sepzok.share.consume === 'function') {
    sepzok.share.getPending?.().then((pending) => {
      if (!pending) return
      return sepzok.share.consume()
    }).then((share) => {
      if (!share) return
      const incoming = String(share.text || share.url || '').trim()
      if (incoming) {
        byId('input').value = incoming
        toast('已接住分享')
      }
    }).catch(() => { /* preview has no share */ })
  }
}

boot()
