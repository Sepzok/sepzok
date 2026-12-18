import type { AppFileMap, PocketApp } from '../../types'
import { newId } from '../id'
import { requireActiveScene } from './builtinScenes'
import { putScene, validateSceneWires } from './sceneDb'
import type { PocketScene } from './types'

export const SCENE_STUDIO_PRESET = 'sepzap-scene-studio'

export function isSceneStudioApp(app: PocketApp): boolean {
  return app.presetId === SCENE_STUDIO_PRESET
}

export function formatComposableDomains(): string {
  return '内置工厂域应用已下架（阅读书房、生活计划、日记、课表、输入资料等）。可用任意带 ports 的轻应用作为 depends。'
}

export function formatSceneTemplates(): string {
  return '内置场景模板已下架（生活节奏、交付工作台、教师工作日）。'
}

export function parseSceneJson(raw: string): PocketScene {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    throw new Error('scene.json 不是合法 JSON')
  }
  const root = data as { scene?: Partial<PocketScene> } & Partial<PocketScene>
  const body = (root.scene || root) as Partial<PocketScene>
  if (!body.name?.trim()) throw new Error('场景缺少 name')
  if (!Array.isArray(body.depends)) throw new Error('场景缺少 depends 数组')
  if (!Array.isArray(body.slots)) throw new Error('场景缺少 slots 数组')
  if (!Array.isArray(body.wires)) throw new Error('场景缺少 wires 数组')
  const now = Date.now()
  const kind =
    body.kind === 'home' || body.kind === 'compose' ? body.kind : 'compose'
  if (kind === 'home' && !body.homeAppId && !body.homePresetId) {
    throw new Error('home 场景缺少 homeAppId 或 homePresetId')
  }
  const scene: PocketScene = {
    id: typeof body.id === 'string' && body.id ? body.id : newId('scene'),
    name: body.name.trim(),
    description: body.description || '',
    sceneKey: body.sceneKey,
    kind,
    skinId: body.skinId,
    homeAppId: body.homeAppId,
    homePresetId: body.homePresetId,
    depends: body.depends,
    slots: body.slots,
    chrome: body.chrome,
    wires: body.wires,
    policy: body.policy,
    createdAt: typeof body.createdAt === 'number' ? body.createdAt : now,
    updatedAt: now,
  }
  validateSceneWires(scene)
  return scene
}

export async function createSceneStudioApp(): Promise<PocketApp> {
  const active = await requireActiveScene()
  const sceneJson = JSON.stringify(
    {
      format: 'sepzap-scene',
      version: 1,
      scene: {
        id: active.id,
        name: active.name,
        description: active.description,
        sceneKey: active.sceneKey,
        depends: active.depends,
        slots: active.slots,
        chrome: active.chrome,
        wires: active.wires,
        policy: active.policy,
      },
    },
    null,
    2,
  )
  const files: AppFileMap = {
    'scene.json': sceneJson,
    'README.md':
      '# 场景编排\n\n编辑 scene.json（depends / slots / wires）。用场景 Agent 工具校验并保存。\n',
  }
  const now = Date.now()
  return {
    id: newId('app'),
    name: `场景编排 · ${active.name}`,
    description: '声明式编辑 Sepzok 场景（非业务轻应用）',
    files,
    entry: 'README.md',
    messages: [],
    createdAt: now,
    updatedAt: now,
    role: 'app',
    presetId: SCENE_STUDIO_PRESET,
  }
}

export async function persistSceneFromFiles(
  files: AppFileMap,
): Promise<PocketScene> {
  const raw = files['scene.json']
  if (!raw) throw new Error('工作区缺少 scene.json')
  const scene = parseSceneJson(raw)
  await putScene(scene)
  return scene
}
