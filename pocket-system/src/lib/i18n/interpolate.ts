import type { MessageParams } from './types.ts'

/** Replace `{name}` placeholders. Unknown placeholders left as-is. */
export function interpolate(
  template: string,
  params?: MessageParams,
): string {
  if (!params) return template
  return template.replace(/\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g, (match, name: string) => {
    if (Object.prototype.hasOwnProperty.call(params, name)) {
      return String(params[name])
    }
    return match
  })
}
