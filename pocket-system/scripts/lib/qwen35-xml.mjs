/**
 * Qwen3.5 native tool XML (qwen3_coder), not Hermes JSON-in-<tool_call>.
 * Qwen3.5 native function tags; do not force JSON tool calls.
 */

export function stripThink(text) {
  return String(text || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .trim()
}

function paramValue(inner) {
  return String(inner || '')
    .replace(/^\s+|\s+$/g, '')
    .replace(/\n+/g, '\n')
}

/**
 * Parse
 * <tool_call>
 * <function=name>
 * <parameter=key>value</parameter>
 * </function>
 * </tool_call>
 *
 * Also accepts a bare <function=…> without the outer tool_call.
 * Repeated parameter names become string[].
 */
export function parseQwenXmlFunctions(text) {
  const src = stripThink(text)
  if (!src) return []
  const out = []
  const fnRe = /<function=([a-zA-Z0-9_]+)>([\s\S]*?)<\/function>/gi
  let match
  let n = 0
  while ((match = fnRe.exec(src))) {
    const name = match[1].trim()
    const body = match[2]
    const params = {}
    const pRe = /<parameter=([a-zA-Z0-9_]+)>([\s\S]*?)<\/parameter>/gi
    let p
    while ((p = pRe.exec(body))) {
      const key = p[1].trim()
      const value = paramValue(p[2])
      if (params[key] === undefined) params[key] = value
      else if (Array.isArray(params[key])) params[key].push(value)
      else params[key] = [params[key], value]
    }
    n += 1
    out.push({ id: `xml_fn_${n}`, name, params })
  }
  return out
}

export function xmlItems(params, key = 'item') {
  const raw = params?.[key]
  if (raw == null) return []
  return (Array.isArray(raw) ? raw : [raw]).map((row) => String(row).trim()).filter(Boolean)
}

/** 2B often drops <function=> and only writes <parameter=item>. */
export function parseQwenXmlOrphanParams(text, key = 'item') {
  const src = stripThink(text)
  const out = []
  const pRe = new RegExp(`<parameter=${key}>([\\s\\S]*?)</parameter>`, 'gi')
  let p
  while ((p = pRe.exec(src))) {
    const value = paramValue(p[1])
    if (value) out.push(value)
  }
  return out
}
