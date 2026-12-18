/**
 * Model-free skill args from a chip label or typed line.
 */

export function inferDirectAct(text, fallbackText) {
  const src = String(text || '').trim()
  if (!src) return null
  if (/唤起|叫醒|全屏/.test(src)) {
    return { skill: 'alert', args: argsForSkill('alert', src, fallbackText) }
  }
  if (/提醒|分钟后|小时后/.test(src)) {
    return { skill: 'remind', args: argsForSkill('remind', src, fallbackText) }
  }
  if (/记下|记住/.test(src)) {
    return { skill: 'note', args: argsForSkill('note', src, fallbackText) }
  }
  if (/搜|查一下|搜一下/.test(src)) {
    return { skill: 'search', args: argsForSkill('search', src, fallbackText) }
  }
  if (/朗读|读出来|读一遍/.test(src)) {
    return { skill: 'speak', args: argsForSkill('speak', src, fallbackText) }
  }
  return null
}

export function argsForSkill(skill, hint, fallbackText) {
  const src = String(hint || '').trim()
  const fallback = String(fallbackText || '').trim()
  if (skill === 'remind') {
    return {
      inMinutes: minutesIn(src) || minutesIn(fallback) || 10,
      title: titleFrom(src, titleFrom(fallback, '提醒')),
    }
  }
  if (skill === 'alert') {
    return {
      inMinutes: minutesIn(src) || minutesIn(fallback) || 5,
      title: titleFrom(src, titleFrom(fallback, '该看一眼')),
    }
  }
  if (skill === 'note') return { text: noteBody(src) || fallback }
  if (skill === 'search') return { query: queryFrom(src) || queryFrom(fallback) }
  if (skill === 'speak') return { text: speakBody(src) || fallback }
  return {}
}

function queryFrom(text) {
  return String(text || '')
    .replace(/^(帮我)?(搜|查)(一下)?/, '')
    .trim()
}

function speakBody(text) {
  return String(text || '')
    .replace(/^(朗读|读出来|读一遍)/, '')
    .trim()
}

function minutesIn(text) {
  const hour = String(text || '').match(/(\d+)\s*小时/)
  if (hour) return Number(hour[1]) * 60
  const min = String(text || '').match(/(\d+)\s*分钟/)
  if (min) return Number(min[1])
  return 0
}

function titleFrom(text, fallback) {
  const cut = String(text || '')
    .replace(/^(请)?(帮我)?/, '')
    .replace(/\d+\s*(分钟|小时)后/, '')
    .replace(/提醒我?|唤起|叫醒/, '')
    .trim()
  return cut || fallback
}

function noteBody(text) {
  return String(text || '')
    .replace(/^(请)?(帮我)?(记下|记住)(刚才的事)?/, '')
    .trim()
}
