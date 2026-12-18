/** Visual box of the create page dock thumb, relative to the dock. */

export type CreateDockThumbRect = {
  left: number
  top: number
  width: number
  height: number
}

const MIN = 2

export function readCreateDockThumbRect(
  dock: { getBoundingClientRect: () => { left: number; top: number } },
  active: {
    getBoundingClientRect: () => {
      left: number
      top: number
      width: number
      height: number
    }
  } | null,
): CreateDockThumbRect | null {
  if (!active) return null
  const dockBox = dock.getBoundingClientRect()
  const box = active.getBoundingClientRect()
  if (box.width < MIN || box.height < MIN) return null
  return {
    left: box.left - dockBox.left,
    top: box.top - dockBox.top,
    width: box.width,
    height: box.height,
  }
}

export function createDockActiveTestId(input: {
  ideaOpen?: boolean
  processOpen?: boolean
  planOpen?: boolean
  previewOpen?: boolean
}): string | null {
  if (input.ideaOpen) return 'create-open-idea'
  if (input.processOpen) return 'create-open-process'
  if (input.planOpen) return 'create-open-plan'
  if (input.previewOpen) return 'create-open-preview'
  return null
}
