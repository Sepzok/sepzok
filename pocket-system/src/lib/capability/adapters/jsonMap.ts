/** Declarative field rename — no community JS in the gateway process. */

export type JsonMapConfig = {
  fields?: Record<string, string>
}

export function applyJsonMap(
  args: unknown,
  jsonMap?: JsonMapConfig | null,
): Record<string, unknown> {
  const incoming =
    args && typeof args === 'object' && !Array.isArray(args)
      ? { ...(args as Record<string, unknown>) }
      : {}
  if (incoming.baseUrl) {
    throw new Error('禁止在 invoke 参数中覆盖 baseUrl')
  }
  let src: Record<string, unknown>
  if (incoming.body && typeof incoming.body === 'object' && !Array.isArray(incoming.body)) {
    src = { ...(incoming.body as Record<string, unknown>) }
  } else if (
    incoming.arguments &&
    typeof incoming.arguments === 'object' &&
    !Array.isArray(incoming.arguments)
  ) {
    src = { ...(incoming.arguments as Record<string, unknown>) }
  } else {
    src = { ...incoming }
    delete src.body
    delete src.arguments
    delete src.pathParams
    delete src.headers
    delete src.baseUrl
  }
  const fields = jsonMap?.fields
  if (!fields || typeof fields !== 'object') {
    return { ...incoming, body: src }
  }
  const out: Record<string, unknown> = {}
  for (const [from, to] of Object.entries(fields)) {
    if (from in src && typeof to === 'string' && to.trim()) {
      out[to] = src[from]
    }
  }
  for (const [k, v] of Object.entries(src)) {
    if (!(k in fields) && !(k in out)) out[k] = v
  }
  return { ...incoming, body: out }
}
