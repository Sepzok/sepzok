/** Open channels do not finish a browser OAuth return. */

export function armWebOAuthReturn(
  _show: (message: string) => void,
  _fallback: string,
): void {}

export function consumeWebOAuthReturn(): Promise<string | null> {
  return Promise.resolve(null)
}
