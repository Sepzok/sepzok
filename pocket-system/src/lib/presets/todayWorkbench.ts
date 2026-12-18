import type { AppFileMap } from '../../types'
import indexHtml from './today-workbench/index.html?raw'
import mainJs from './today-workbench/main.js?raw'
import stylesCss from './today-workbench/styles.css?raw'

export const TODAY_WORKBENCH_META = {
  name: '今日工作台',
  description: '打开即用的本地个人工作面板，断网可用。',
  entry: 'index.html',
} as const

/** System share types this builtin can receive. */
export const TODAY_WORKBENCH_ACCEPT_SHARE = {
  mimeTypes: ['text/plain', 'text/*', 'image/*'],
} as const

export function getTodayWorkbenchFiles(): AppFileMap {
  return {
    'index.html': indexHtml,
    'styles.css': stylesCss,
    'main.js': mainJs,
  }
}
