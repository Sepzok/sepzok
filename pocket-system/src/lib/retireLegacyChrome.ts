/** One-shot cleanup: drop iframe homes and crude scene-domain apps. */

import { deleteApp, listApps } from './db.ts'
import { saveHostHomeMode } from './hostHome.ts'
import { removeRecentAppId } from './recentApps.ts'
import { setActiveSceneId } from './scene/activeScene.ts'
import { deleteScene, listScenes } from './scene/sceneDb.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from './hostStorage.ts'

const RETIRED_APP_IDS = new Set<string>([
  'pocket-home-v1',
  'pocket-home-v2',
  'pocket-home-v3',
  'pocket-home-v4',
  'pocket-home-v5',
  'pocket-home-v6',
  'sepzok-home-v1',
  'sepzok-home-v2',
  'sepzok-home-v3',
  'sepzok-home-v4',
  'sepzok-home-v5',
  'sepzok-home-v6',
  'pocket-intake',
  'pocket-requirements',
  'pocket-tasks',
  'pocket-acceptance',
  'pocket-schedule',
  'pocket-attention',
  'pocket-students',
  'pocket-teaching-notes',
  'pocket-reader',
  'pocket-life-plan',
  'pocket-journal',
  'sepzap-scene-studio',
])

const RETIRED_PRESET_IDS = new Set<string>([
  'home-v1',
  'home-v2',
  'home-v3',
  'home-v4',
  'home-v5',
  'home-v6',
  'pocket-intake',
  'pocket-requirements',
  'pocket-tasks',
  'pocket-acceptance',
  'pocket-schedule',
  'pocket-attention',
  'pocket-students',
  'pocket-teaching-notes',
  'pocket-reader',
  'pocket-life-plan',
  'pocket-journal',
  'sepzap-scene-studio',
])

const RETIRED_PACKAGE_KEYS = new Set<string>([
  'pocket.intake',
  'sepzok.intake',
  'pocket.requirements',
  'sepzok.requirements',
  'pocket.tasks',
  'sepzok.tasks',
  'pocket.acceptance',
  'sepzok.acceptance',
  'pocket.schedule',
  'sepzok.schedule',
  'pocket.attention',
  'sepzok.attention',
  'pocket.students',
  'sepzok.students',
  'pocket.teaching-notes',
  'sepzok.teaching-notes',
  'pocket.reader',
  'sepzok.reader',
  'pocket.life-plan',
  'sepzok.life-plan',
  'pocket.journal',
  'sepzok.journal',
])

const RETIRED_SCENE_KEYS = new Set<string>([
  'pocket.scene.delivery-desk',
  'pocket.scene.teacher-workday',
  'pocket.scene.life-rhythm',
])

const RETIRED_TEMPLATE_IDS = new Set<string>([
  ...RETIRED_PRESET_IDS,
  'scene-delivery-desk',
  'scene-teacher-workday',
  'scene-life-rhythm',
])

/** Distinctive factory titles — not generic words like 任务 / 需求 / 课表. */
const RETIRED_NAMES = new Set<string>([
  '阅读书房',
  '生活计划',
  '日记与随笔',
  '输入资料',
  '验收结果',
  '特别关注',
  '学生与班级',
  '教学笔记',
  'Reading room',
])

const FACTORY_FILE_RE =
  /\/\* pocket domain:|STORAGE_KEY\s*=\s*["']pocket-domain-/

const RETIRED_COPY_SUFFIX_RE = /(?:的副本|\s*\(copy\))$/i

export function isRetiredComposeSceneKey(sceneKey?: string): boolean {
  return Boolean(sceneKey && RETIRED_SCENE_KEYS.has(sceneKey))
}

function hasFactoryDomainFiles(app: {
  files?: Record<string, string>
}): boolean {
  const files = app.files
  if (!files) return false
  for (const body of Object.values(files)) {
    if (typeof body === 'string' && FACTORY_FILE_RE.test(body)) return true
  }
  return false
}

function nameLooksRetired(name?: string): boolean {
  if (!name) return false
  const trimmed = name.trim()
  if (RETIRED_NAMES.has(trimmed)) return true
  const base = trimmed.replace(RETIRED_COPY_SUFFIX_RE, '').trim()
  return RETIRED_NAMES.has(base)
}

export function isRetiredLegacyChromeApp(app: {
  id: string
  name?: string
  presetId?: string
  packageKey?: string
  role?: string
  files?: Record<string, string>
  origin?: { templateId?: string }
}): boolean {
  if (RETIRED_APP_IDS.has(app.id)) return true
  if (app.presetId && RETIRED_PRESET_IDS.has(app.presetId)) return true
  if (app.packageKey && RETIRED_PACKAGE_KEYS.has(app.packageKey)) return true
  if (app.origin?.templateId && RETIRED_TEMPLATE_IDS.has(app.origin.templateId)) {
    return true
  }
  if (hasFactoryDomainFiles(app)) return true
  if (nameLooksRetired(app.name)) return true
  return false
}

function clearFactoryDomainLocalStorage(): void {
  if (typeof localStorage === 'undefined') return
  const keys: string[] = []
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (key && key.startsWith('pocket-domain-')) keys.push(key)
  }
  for (const key of keys) hostStorageRemove(key)
}

/** Bump if RETIRED_APP_IDS / RETIRED_PRESET_IDS grow. */
export const RETIRE_LEGACY_CHROME_KEY = 'sepzok.chrome.retiredLegacy.v1'

function retireLegacyChromeDone(): boolean {
  try {
    return hostStorageGet(RETIRE_LEGACY_CHROME_KEY) === '1'
  } catch {
    return true
  }
}

function markRetireLegacyChromeDone(): void {
  try {
    hostStorageSet(RETIRE_LEGACY_CHROME_KEY, '1')
  } catch {
    /* private mode */
  }
}

/** Delete matching personal copies already on this device. One-time. */
export async function purgeRetiredLegacyChrome(): Promise<string[]> {
  if (retireLegacyChromeDone()) return []
  const removed: string[] = []
  const apps = await listApps()
  for (const app of apps) {
    if (!isRetiredLegacyChromeApp(app)) continue
    await deleteApp(app.id)
    removeRecentAppId(app.id)
    removed.push(app.id)
  }
  const scenes = await listScenes()
  for (const scene of scenes) {
    if (!isRetiredComposeSceneKey(scene.sceneKey)) continue
    await deleteScene(scene.id)
    removed.push(scene.id)
  }
  if (removed.length) clearFactoryDomainLocalStorage()
  markRetireLegacyChromeDone()
  return removed
}

export async function retireLegacyHomeAndSceneApps(): Promise<string[]> {
  const removed = await purgeRetiredLegacyChrome()
  if (removed.length) {
    saveHostHomeMode('list')
    setActiveSceneId(null)
  }
  return removed
}
