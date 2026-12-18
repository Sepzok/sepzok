/** The chat engine plugin fills these. An empty hook rejects every imported text weight. */

type ArchAllow = (arch: string) => boolean

let allowText: ArchAllow | null = null
let allowVision: ArchAllow | null = null

export function registerSlotArchitectures(next: {
  text: readonly string[]
  vision: readonly string[]
}): void {
  const text = new Set(next.text)
  const vision = new Set(next.vision)
  allowText = (arch) => text.has(arch)
  allowVision = (arch) => vision.has(arch)
}

export function resetSlotArchitecturesForTests(): void {
  allowText = null
  allowVision = null
}

export function slotArchAllowsText(arch: string): boolean {
  return allowText?.(arch) === true
}

export function slotArchAllowsVision(arch: string): boolean {
  return allowVision?.(arch) === true
}
