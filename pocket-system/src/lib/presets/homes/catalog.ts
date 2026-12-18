import type { AppFileMap, HomePresetId, PocketApp } from '../../../types'
import hostClient from './host-client.js?raw'
import v1Html from './v1-today-pocket/index.html?raw'
import v1Css from './v1-today-pocket/styles.css?raw'
import v1Js from './v1-today-pocket/main.js?raw'
import v2Html from './v2-dashboard-grid/index.html?raw'
import v2Css from './v2-dashboard-grid/styles.css?raw'
import v2Js from './v2-dashboard-grid/main.js?raw'
import v3Html from './v3-single-focus/index.html?raw'
import v3Css from './v3-single-focus/styles.css?raw'
import v3Js from './v3-single-focus/main.js?raw'
import v4Html from './v4-scene-home/index.html?raw'
import v4Css from './v4-scene-home/styles.css?raw'
import v4Js from './v4-scene-home/main.js?raw'
import v5Html from './v5-terminal-home/index.html?raw'
import v5Css from './v5-terminal-home/styles.css?raw'
import v5Js from './v5-terminal-home/main.js?raw'
import v6Html from './v6-terminal-dark-home/index.html?raw'
import v6Css from './v6-terminal-dark-home/styles.css?raw'
import v6Js from './v6-terminal-dark-home/main.js?raw'

export interface HomePresetMeta {
  presetId: HomePresetId
  /** Stable IndexedDB id */
  appId: string
  name: string
  description: string
  dir: string
}

export const HOME_PRESETS: HomePresetMeta[] = [
  {
    presetId: 'home-v1',
    appId: 'sepzok-home-v1',
    name: '今日随造',
    description: '温暖日常首页：大入口 + 我的应用。',
    dir: 'src/lib/presets/homes/v1-today-pocket',
  },
  {
    presetId: 'home-v2',
    appId: 'sepzok-home-v2',
    name: '仪表盘宫格',
    description: '清晰工具墙：快捷条 + 应用磁贴。',
    dir: 'src/lib/presets/homes/v2-dashboard-grid',
  },
  {
    presetId: 'home-v3',
    appId: 'sepzok-home-v3',
    name: '单主应用焦点',
    description: '少选择：突出继续使用一个主应用。',
    dir: 'src/lib/presets/homes/v3-single-focus',
  },
  {
    presetId: 'home-v4',
    appId: 'sepzok-home-v4',
    name: '情景首页',
    description: '按出门前 / 工作时 / 随手记组织入口。',
    dir: 'src/lib/presets/homes/v4-scene-home',
  },
  {
    presetId: 'home-v5',
    appId: 'sepzok-home-v5',
    name: '制作台',
    description: 'Studio 终端感：继续上次 + 应用列表 + 快捷进 Studio。',
    dir: 'src/lib/presets/homes/v5-terminal-home',
  },
  {
    presetId: 'home-v6',
    appId: 'sepzok-home-v6',
    name: '制作台 · 暗色',
    description: '暗绿终端：继续上次 + 应用列表 + 快捷进 Studio。',
    dir: 'src/lib/presets/homes/v6-terminal-dark-home',
  },
]

function pack(html: string, css: string, js: string): AppFileMap {
  return {
    'index.html': html,
    'styles.css': css,
    'main.js': `${hostClient}\n${js}`,
  }
}

const FILES: Record<HomePresetId, AppFileMap> = {
  'home-v1': pack(v1Html, v1Css, v1Js),
  'home-v2': pack(v2Html, v2Css, v2Js),
  'home-v3': pack(v3Html, v3Css, v3Js),
  'home-v4': pack(v4Html, v4Css, v4Js),
  'home-v5': pack(v5Html, v5Css, v5Js),
  'home-v6': pack(v6Html, v6Css, v6Js),
}

export function getHomePresetMeta(presetId: string): HomePresetMeta | undefined {
  return HOME_PRESETS.find((p) => p.presetId === presetId)
}

export function getHomeFiles(presetId: HomePresetId): AppFileMap {
  return { ...FILES[presetId] }
}

export function createHomeApp(presetId: HomePresetId): PocketApp {
  const meta = getHomePresetMeta(presetId)
  if (!meta) throw new Error(`未知首页预制：${presetId}`)
  const now = Date.now()
  return {
    id: meta.appId,
    name: meta.name,
    description: meta.description,
    files: getHomeFiles(presetId),
    entry: 'index.html',
    messages: [],
    createdAt: now,
    updatedAt: now,
    role: 'home',
    presetId,
  }
}

export function restoreHomeAppFiles(app: PocketApp): PocketApp {
  const presetId = (app.presetId || 'home-v1') as HomePresetId
  const meta = getHomePresetMeta(presetId)
  if (!meta) return app
  return {
    ...app,
    name: meta.name,
    description: meta.description,
    files: getHomeFiles(presetId),
    entry: 'index.html',
    role: 'home',
    presetId,
    updatedAt: Date.now(),
  }
}
