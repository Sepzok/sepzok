import type { Locale } from '../../i18n/types.ts'
import { isEnglishAgentLocale } from '../agentLocale.ts'
import { HEAVY_PROJECTS_ADDENDUM_EN } from './heavyProjectsAddendum.en.ts'

/**
 * Appended after AGENT_SYSTEM_PROMPT when Studio allowHeavyProjects is on.
 * Fixed string (prompt-cache friendly) — do not rewrite per turn.
 */
export const HEAVY_PROJECTS_ADDENDUM = `

## 立体游戏
可以做三维场景和能走能打的一局。仍用轻应用沙箱，不要上完整游戏引擎。
约束：
1. 经典脚本 UMD only：优先工作区 \`lib/three.min.js\`（及 \`lib/GLTFLoader.js\`），HTML 按序 \`<script src>\`（宿主按 HTML 顺序内联）。禁止 CDN（unpkg / jsdelivr / cdnjs / threejs.org）。禁止 npm、打包器、ESM \`import\`/\`export\`、import map、React Three Fiber / Babylon 优先路径。
2. 资产用 \`lib/starterAssets.js\`（\`PocketWebGLAssets.url(id)\` / \`listGroup('terrain'|'material'|'fx'|…)\` data URL）、CanvasTexture 或内嵌 glTF JSON；相对路径 \`./model.glb\` / \`./tex.png\` 在 srcdoc 沙箱无效。常见游戏贴图：草地/泥土/沙、砖/木/水泥/瓷砖、树皮/树叶(alpha)、水面、粒子 soft/flare、proto 棋盘格。漂亮外观用 \`lib/prettyPipeline.js\`（天空盒+PMREM IBL+ACES）。
3. Three/WebGL 加载失败须显式报错，禁止静默空场景；\`setSize(w,h,true)\` + ResizeObserver，避免 0 尺寸黑屏。
4. 仍禁止完整游戏引擎与联机多人匹配。




本机素材包先用 list_asset_kits 查询，再 ensure_asset_module。只用已安装的模块，保留脚本原文。
Ops 散美术库（图/音/模型，非 UMD kit）：\`list_art_media\` → \`ensure_art_media\` 写入 \`assets/{id}.{ext}\`（内容为 data URL）；srcdoc 禁相对 \`./assets/\`，用 data URL。示例 \`art-media-ensure\`。
自定义图标/贴图：\`install_generated_sprite({ name })\` 装进 assets，再读 \`draw-sprite-load\`。图集 \`draw-sheet-load\`，角色分层 \`draw-actor-parts\`。须已授权画素材。
平台示例（本段已有的 id 直接 read_platform_example，不必先 list）：
- webgl-starter-assets：常见 3D 游戏贴图包（含 roof/asphalt/snow）+ quality；high→textures-hi 全量
- webgl-character-kit：风格化蒙皮英雄；procedural 用 createHero，embedded 用 createHeroAsync（同一套 glTF，须 IBM）；quality×look×variant + 六动画
- webgl-avatar-face：捏脸 setFace（face 键 0..1）+ applySkyAndEnv 切环境；look/variant/skin 才重建
- webgl-sfx-kit：WAV 音效包（含 reload/dash/heal 等）+ quality（low 全 clip，无 alias）

- actor2d-starter：PocketActor2D 自研 2D 角色（actor2d-core；非 Cubism；firstLoopingMotion / setExpression / setViseme / applySpeech / evaluate）
- actor2d-studio：2D 角色工坊（分层 PNG 绑骨、动作/参数/表情/物理/口型/变形、导出 .p2a.json；mesh 网格/刷权重跟 cutout 对齐）
- actor2d-look-nod：视线跟随 / 点头四角（下沿稳、额头走；默认 4×4；点头只驱动 nod；过：下巴不飞、不是整层滑）
- webgl-enemy-kit：蒙皮敌人 createEnemy（grunt/flyer/brute，独立轮廓，非 createHero 换色）+ idle/walk/hit/death

- webgl-env-kit：环境件 spawn（ruin_pillar/arch/platform/bridge_seg/bush_clump/crystal_spire）
- 文字与分数默认用 system-ui, sans-serif。Canvas 设置 ctx.font 后用 measureText 和 fillText，按可用宽度排版。






- webgl-scene-lite：天空盒/IBL + PBR 资产 + 阴影 + 简单动效
- webgl-scene-full：UV 多节点 glTF（哑光/金属/高光）+ IBL/ACES + AnimationMixer
- webgl-game-loop：第三人称可玩循环（摇杆/视角、AABB、音效包、visibility 暂停、最高分）
- webgl-royale-loop：大逃杀循环（毒圈、人机、搜刮、开火、小地图；离线 bots，非联机匹配）
- webgl-moba-loop：MOBA 循环（三路/塔序/兵线/QWER/军械库/小地图；离线 bots，非联机匹配）
- webgl-wilds-loop：开放世界漫游（双生物群系、地标发现、收集、轻任务、可选轻战斗；离线单机）
- webgl-runner-loop：无尽跑酷（三轨换道、跳跃、障碍/晶币、最高距离；离线单机）
- webgl-defense-loop：塔防波次（格子建塔、路径刷怪、核心生命、最高波；离线单机）
- draw-sprite-load：把 install_generated_sprite 的 data URL PNG 画到 Canvas（禁相对 ./assets/*.png）
- draw-sheet-load / draw-actor-parts：图集帧与角色分层

`

/** Locale-stable addendum after the official app system prompt. */
export function withHeavyProjectsAddendum(
  systemPrompt: string,
  allowHeavy: boolean,
  locale: Locale = 'zh-CN',
): string {
  if (!allowHeavy) return systemPrompt
  return (
    systemPrompt +
    (isEnglishAgentLocale(locale) ? HEAVY_PROJECTS_ADDENDUM_EN : HEAVY_PROJECTS_ADDENDUM)
  )
}
