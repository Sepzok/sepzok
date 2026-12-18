/**
 * Sepzok platform example: light-app personal assistant action loop
 * Source of truth for Agent tool read_platform_example id=companion-act
 *
 * Compose existing host bridges (ai.chatStream, remind, alert, web, speech).
 * Do not invent a new window.sepzok.* API. Do not run a desktop-agent loop inside the iframe.
 * Keep the leading system prompt stable; put per-turn skill status before the last user turn.
 * Missing bridge → throw / tell the user to authorize; never hardcode keys.
 *
 * Action protocol the model must emit:
 *   <act skill="remind">{"inMinutes":30,"title":"Meeting"}</act>
 * Skills: remind · alert · note · search · speak
 */

function hasChatStream() {
  return typeof sepzok !== 'undefined' && sepzok.ai && typeof sepzok.ai.chatStream === 'function'
}

function parseActBlocks(text) {
  var re = /<act\s+skill=["']([a-z][a-z0-9-]*)["']\s*>([\s\S]*?)<\/act>/gi
  var acts = []
  var m
  while ((m = re.exec(String(text || '')))) {
    var args = {}
    try {
      args = JSON.parse(String(m[2] || '{}'))
    } catch (e) {
      acts.push({ skill: m[1], error: 'Action arguments are not valid JSON' })
      continue
    }
    acts.push({ skill: m[1], args: args })
  }
  return acts
}

async function runCompanionAct(skill, args) {
  if (skill === 'remind') {
    if (!sepzok.remind) throw new Error('sepzok.remind is not available here')
    var perm = await sepzok.remind.getPermission()
    if (perm === 'default') perm = await sepzok.remind.requestPermission()
    if (perm !== 'granted') throw new Error('Notification permission was not granted')
    return sepzok.remind.schedule({
      in: Math.max(1, Number(args.inMinutes) || 10) * 60 * 1000,
      title: String(args.title || 'Reminder'),
      body: String(args.body || ''),
      tag: 'companion-act',
      mode: 'persist',
    })
  }
  if (skill === 'search') {
    var q = String(args.query || '').trim()
    if (!q) throw new Error('Need search query')
    if (sepzok.web && typeof sepzok.web.search === 'function') {
      return sepzok.web.search({ query: q, count: 6 })
    }
    if (!sepzok.capability) throw new Error('Web-search bridge is not available; grant sepzok-web')
    return sepzok.capability.invoke('sepzok-web', 'web_search', { body: { query: q, count: 6 } })
  }
  throw new Error('No such skill: ' + skill)
}

function streamThenAct(messages, onReceipt) {
  if (!hasChatStream()) {
    throw new Error('sepzok.ai.chatStream needs host AI configured; do not hardcode API keys.')
  }
  var acc = ''
  return sepzok.ai.chatStream({
    messages: messages || [],
    onDelta: function (t) { acc += String(t || '') },
    onDone: function (p) {
      var full = (p && p.text) || acc
      var acts = parseActBlocks(full)
      acts.forEach(function (act) {
        if (act.error) { onReceipt({ ok: false, summary: act.error }); return }
        runCompanionAct(act.skill, act.args).then(function (raw) {
          onReceipt({ ok: true, skill: act.skill, raw: raw })
        }).catch(function (err) {
          onReceipt({ ok: false, summary: err instanceof Error ? err.message : String(err) })
        })
      })
    },
    onError: function (e) { onReceipt({ ok: false, summary: e }) },
  })
}

void streamThenAct
void parseActBlocks
