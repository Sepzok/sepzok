import { palette } from './apps/palette.ts'
import { draw } from './apps/draw.ts'
import type { Page, T } from './base.ts'
export const artPages: Record<string, (t: T) => Page> = {
  draw,
  palette,
}
