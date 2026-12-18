import type {
  AppFileMap,
  PocketApp,
  PocketSkinPackage,
  UserSkinRecord,
} from '../types.ts'
import {
  migrateHostTokensNavKeys,
  validateHostTokens,
} from './hostTokens.ts'
import { isBuiltinSkinId, isUserSkinId } from './skin.ts'
import { validateShellNav } from './shellNav.ts'

const THEME_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/

export function toSkinPackage(
  skin: UserSkinRecord,
  home: PocketApp,
): PocketSkinPackage {
  const nav = skin.nav ? validateShellNav(skin.nav) : undefined
  return {
    format: 'sepzap-skin',
    version: 1,
    exportedAt: new Date().toISOString(),
    skin: {
      id: skin.id,
      label: skin.label,
      description: skin.description,
      colorScheme: skin.colorScheme,
      themeColor: skin.themeColor,
      hostTokens: validateHostTokens(skin.hostTokens),
      ...(nav ? { nav } : {}),
      home: {
        name: home.name,
        description: home.description,
        entry: home.entry || 'index.html',
        files: { ...home.files },
        messages: Array.isArray(home.messages) ? home.messages : [],
      },
    },
  }
}

export function serializeSkinPackage(
  skin: UserSkinRecord,
  home: PocketApp,
): string {
  return JSON.stringify(toSkinPackage(skin, home), null, 2)
}

export function parseSkinPack(raw: string): PocketSkinPackage {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    throw new Error('不是有效的 JSON 皮肤包。')
  }
  const pkg = data as PocketSkinPackage
  if (pkg.format !== 'sepzap-skin' || pkg.version !== 1 || !pkg.skin) {
    throw new Error('皮肤包格式无法识别。需要 Sepzok 导出的 sepzap-skin v1。')
  }
  const s = pkg.skin
  if (!isUserSkinId(s.id)) {
    throw new Error(`皮肤 id 须以 user_ 开头：${String(s.id)}`)
  }
  if (isBuiltinSkinId(s.id)) {
    throw new Error(`不能导入占用内置皮肤 id 的包：${s.id}`)
  }
  if (!s.label?.trim()) {
    throw new Error('皮肤包缺少 label。')
  }
  if (s.colorScheme !== 'light' && s.colorScheme !== 'dark') {
    throw new Error('colorScheme 须为 light 或 dark。')
  }
  if (typeof s.themeColor !== 'string' || !THEME_COLOR_RE.test(s.themeColor)) {
    throw new Error('themeColor 须为 #hex。')
  }
  s.hostTokens = validateHostTokens(migrateHostTokensNavKeys(s.hostTokens || {}))
  const nav = validateShellNav(s.nav)
  if (nav) s.nav = nav
  else delete s.nav
  if (!s.home?.files || typeof s.home.files !== 'object') {
    throw new Error('皮肤包缺少 home.files。')
  }
  if (
    !s.home.files['index.html'] &&
    !s.home.files[s.home.entry || 'index.html']
  ) {
    throw new Error('皮肤包首页缺少入口 HTML。')
  }
  return pkg
}

/** Soft check for home capability matrix strings (Agent / live smoke). */
export function assertHomeCapabilityMatrix(files: AppFileMap): void {
  const js = `${files['main.js'] || ''}\n${files['index.html'] || ''}`
  const required = [
    'createSepzokHostClient',
    'openSettings',
    'openLibrary',
    'openStudio',
    'listApps',
    'openApp',
    'installPreset',
  ]
  const missing = required.filter((s) => !js.includes(s))
  if (missing.length) {
    throw new Error(`首页缺少必达 host API：${missing.join(', ')}`)
  }
}
