/** Mutable run bag for split execute helpers (same-tick, single flight). */
export let studioAgentRunCtx: Record<string, any> = {}

export function setStudioAgentRunCtx(next: Record<string, any>): void {
  studioAgentRunCtx = next
}
