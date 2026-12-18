# 3D 角色与音效（`webgl-character`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `webgl-character` |
| name | 3D 角色与音效 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `heavy3d` |
| status | `ready` |
| version | `1.0.0` |
| packageSlug | `webgl-scene-character` |
| packageKey | `—` |
| platformExampleIds | `webgl-character-kit`, `webgl-sfx-kit`, `webgl-starter-assets` |
| heavy | `true` |

## 2. 用户价值

教学演示：风格化蒙皮英雄（quality × source × look × variant × 六动画；procedural 为默认同步路径，embedded 为同一套 glTF）、WAV 音效包、草地天空盒（须打开立体游戏；Three + characterKit + sfxAssets 内联）。

## 3. 范围与非目标

- **范围内**：官方模板复制；`createHero({ quality, look, variant })`（procedural）与 `createHeroAsync`（embedded）及音效 API（默认 `medium` + `procedural`）。
- **非目标**：完整骨骼编辑器、外链 MP3/GLB（embedded 仅用模块内 glTF JSON；character-kit 已含 GLTFLoader）。

## 4. 依赖宿主 API / 权限 / 网关

- platform-examples: `webgl-character-kit`, `webgl-sfx-kit`, `webgl-starter-assets`

## 5. 文件结构

`index.html` / `styles.css` / `main.js` + `lib/three.min.js` / `starterAssets.js` / `prettyPipeline.js` / `sfxAssets.js` / `characterKit.js`
