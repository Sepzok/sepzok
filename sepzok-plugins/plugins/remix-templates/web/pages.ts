import type { Page, T } from './base.ts'
import { dailyPages } from './daily.ts'
import { homePages } from './home.ts'
import { learnPages } from './learn.ts'
import { workPages } from './work.ts'
import { artPages } from './art.ts'
export const pages: Record<string, (t: T) => Page> = {
  ...dailyPages,
  ...homePages,
  ...learnPages,
  ...workPages,
  ...artPages,
}
