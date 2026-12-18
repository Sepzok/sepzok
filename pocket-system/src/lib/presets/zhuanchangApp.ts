import type { AppFileMap } from '../../types'
import indexHtml from './zhuanchang/index.html?raw'
import mainJs from './zhuanchang/main.js?raw'
import stylesCss from './zhuanchang/styles.css?raw'

export const ZHUANCHANG_META = {
  name: '转场',
  description:
    '转移好过停止：设好回来要做的事，外放一段时间后被唤回开工。本地提醒，断网可用。',
  entry: 'index.html',
} as const

export function getZhuanchangFiles(): AppFileMap {
  return {
    'index.html': indexHtml,
    'styles.css': stylesCss,
    'main.js': mainJs,
  }
}
