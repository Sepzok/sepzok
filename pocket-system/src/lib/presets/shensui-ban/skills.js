/**
 * 随身办 skill probes + execution.
 * Never hardcode API keys. Missing bridge → honest error.
 */

function pocketObj() {
  return typeof sepzok !== 'undefined' ? pocket : null
}

export function probeSkills() {
  const p = pocketObj()
  return {
    chat: Boolean(p && p.ai && (typeof p.ai.chatStream === 'function' || typeof p.ai.chat === 'function')),
    stream: Boolean(p && p.ai && typeof p.ai.chatStream === 'function'),
    remind: Boolean(p && p.remind && typeof p.remind.schedule === 'function'),
    alert: Boolean(p && p.alert && typeof p.alert.schedule === 'function'),
    search: Boolean(p && p.web && typeof p.web.search === 'function'),
    speak: Boolean(p && p.speech && typeof p.speech.speak === 'function'),
    listen: Boolean(p && p.speech && typeof p.speech.listen === 'function'),
    record: Boolean(p && p.speech && typeof p.speech.record === 'function'),
    recognize: Boolean(p && p.speech && typeof p.speech.recognize === 'function'),
    share: Boolean(p && p.share && typeof p.share.send === 'function'),
    listPreview: Boolean(p && p.listPreview && typeof p.listPreview.set === 'function'),
    mascot: Boolean(p && p.mascot && typeof p.mascot.say === 'function'),
  }
}

export function skillStatusLines(probes) {
  const rows = [
    ['对话', probes.chat ? '可用' : '未授权，去设置配对并授权 sepzok-llm'],
    ['提醒', probes.remind ? '可用' : '当前环境无 sepzok.remind'],
    ['唤起', probes.alert ? '可用' : '当前环境无 sepzok.alert'],
    ['搜索', probes.search ? '可用' : '未授权 sepzok-web，或未登录线上服务'],
    ['朗读', probes.speak ? '可用' : '未授权 sepzok-speech'],
    ['听写', probes.listen || probes.record ? '可用' : '未授权语音识别'],
  ]
  return rows.map((r) => r[0] + '：' + r[1]).join('\n')
}

async function ensureRemind() {
  const p = pocketObj()
  if (!p || !p.remind) throw new Error('当前环境无 sepzok.remind')
  let perm = await p.remind.getPermission()
  if (perm === 'default') perm = await p.remind.requestPermission()
  if (perm !== 'granted') throw new Error('通知权限未授予，请在系统设置中允许 Sepzok 通知')
}

function minutesFromArgs(args) {
  const n = Number(args && (args.inMinutes != null ? args.inMinutes : args.minutes))
  if (Number.isFinite(n) && n > 0) return n
  return 0
}

export async function runSkill(skill, args, helpers) {
  const a = args && typeof args === 'object' ? args : {}
  const p = pocketObj()
  if (skill === 'remind') {
    await ensureRemind()
    const title = String(a.title || '随身办提醒').trim() || '随身办提醒'
    const body = String(a.body || '').trim()
    const mins = minutesFromArgs(a)
    const at = Number(a.at)
    const payload = { title, body, tag: 'shensui-ban', mode: 'persist' }
    if (Number.isFinite(at) && at > Date.now()) payload.at = at
    else payload.in = Math.max(1, mins || 10) * 60 * 1000
    const row = await p.remind.schedule(payload)
    return { ok: true, summary: '已设提醒：' + title, detail: payload.in ? Math.round(payload.in / 60000) + ' 分钟后' : '到点', raw: row }
  }
  if (skill === 'alert') {
    if (!p || !p.alert) throw new Error('当前环境无 sepzok.alert')
    const title = String(a.title || '该看一眼').trim() || '该看一眼'
    const body = String(a.body || '').trim()
    const mins = minutesFromArgs(a)
    const cap = await p.alert.getCapabilities()
    if (!cap.backgroundReliable) {
      await p.alert.requestPermission()
    }
    const row = await p.alert.schedule({
      in: Math.max(1, mins || 5) * 60 * 1000,
      title,
      body,
      tag: 'shensui-ban',
    })
    return { ok: true, summary: '已设唤起：' + title, detail: (mins || 5) + ' 分钟后全屏叫醒', raw: row }
  }
  if (skill === 'note') {
    const text = String(a.text || a.body || '').trim()
    if (!text) throw new Error('没有可记下的内容')
    if (helpers && typeof helpers.saveNote === 'function') helpers.saveNote(text)
    return { ok: true, summary: '已记下', detail: text.slice(0, 80) }
  }
  if (skill === 'search') {
    const query = String(a.query || a.q || '').trim()
    if (!query) throw new Error('需要搜索关键词')
    let data
    if (p && p.web && typeof p.web.search === 'function') {
      data = await p.web.search({ query, count: 6 })
    } else if (p && p.capability && typeof p.capability.invoke === 'function') {
      data = await p.capability.invoke('sepzok-web', 'web_search', { body: { query, count: 6 } })
    } else {
      throw new Error('当前无联网搜索。请登录线上服务，配对网关并授权 sepzok-web。')
    }
    const results = (data && data.results) || []
    return {
      ok: true,
      summary: results.length ? '搜到 ' + results.length + ' 条：' + query : '没有搜到：' + query,
      detail: query,
      results: results.slice(0, 6).map((r) => ({
        title: String((r && r.title) || r.url || '无标题'),
        url: String((r && r.url) || ''),
        snippet: String((r && r.snippet) || ''),
      })),
    }
  }
  if (skill === 'speak') {
    const text = String(a.text || '').trim()
    if (!text) throw new Error('没有可朗读的句子')
    if (!p || !p.speech || typeof p.speech.speak !== 'function') {
      throw new Error('当前无语音合成。请授权 sepzok-speech，或到设置下载本机语音。')
    }
    const spoken = await p.speech.speak({ text })
    const audioUrl = spoken && spoken.dataUrl ? String(spoken.dataUrl) : ''
    if (audioUrl) {
      try {
        await new Audio(audioUrl).play()
      } catch {
        /* autoplay may be blocked after the model turn; receipt has 播放 */
      }
    }
    return { ok: true, summary: '已朗读', detail: text.slice(0, 80), audioUrl }
  }
  throw new Error('没有这项本事：' + skill)
}

export async function shareText(text, title) {
  const p = pocketObj()
  if (!p || !p.share || typeof p.share.send !== 'function') {
    throw new Error('当前环境无法分享到其他应用')
  }
  const can = await p.share.canSend()
  if (!can) throw new Error('当前环境无法分享到其他应用')
  return p.share.send({ text: String(text || '').trim(), title: title || '随身办' })
}

export async function publishHomeLine(text) {
  const p = pocketObj()
  if (!p || !p.listPreview || typeof p.listPreview.set !== 'function') return null
  const line = String(text || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!line) {
    await p.listPreview.clear()
    return null
  }
  return p.listPreview.set({ text: line.slice(0, 48), at: Date.now() })
}
