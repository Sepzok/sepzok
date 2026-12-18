/**
 * Parse <act skill="…">{json}</act> blocks from an assistant reply.
 * Used by 随身办 and tested in shensuiBan.test.ts.
 */

function actRe() {
  return /<act\s+skill=["']([a-z][a-z0-9-]*)["']\s*>([\s\S]*?)<\/act>/gi
}

const SKILL_IDS = ['remind', 'alert', 'note', 'search', 'speak']

export function listSkillIds() {
  return SKILL_IDS.slice()
}

export function parseActBlocks(text) {
  const src = String(text || '')
  const acts = []
  const re = actRe()
  let m
  while ((m = re.exec(src))) {
    const skill = String(m[1] || '').toLowerCase()
    let args = {}
    const raw = String(m[2] || '').trim()
    if (raw) {
      try {
        const parsed = JSON.parse(raw)
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          args = parsed
        } else {
          acts.push({ skill, args: {}, error: '动作参数必须是对象' })
          continue
        }
      } catch {
        acts.push({ skill, args: {}, error: '动作参数不是合法 JSON' })
        continue
      }
    }
    if (SKILL_IDS.indexOf(skill) < 0) {
      acts.push({ skill, args, error: '没有这项本事：' + skill })
      continue
    }
    acts.push({ skill, args })
  }
  return acts
}

export function stripActBlocks(text) {
  return String(text || '')
    .replace(actRe(), '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
