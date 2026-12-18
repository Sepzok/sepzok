/** Light regex scrub before sending files to summarizer LLM. */

const PATTERNS: RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{8,}\b/g,
  /\bBearer\s+[A-Za-z0-9._\-+=\/]{8,}/gi,
  /\b(api[_-]?key|access[_-]?token|secret|password)\s*[:=]\s*['"][^'"]{6,}['"]/gi,
  /\b[A-Za-z0-9+/]{40,}={0,2}\b/g,
  /\b[0-9a-f]{32,}\b/gi,
  /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
  /\b1[3-9]\d{9}\b/g,
]

export function scrubText(input: string): string {
  let out = input
  for (const re of PATTERNS) {
    out = out.replace(re, '[REDACTED]')
  }
  return out
}

export function scrubFiles(
  files: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [path, body] of Object.entries(files)) {
    out[path] = scrubText(body)
  }
  return out
}
