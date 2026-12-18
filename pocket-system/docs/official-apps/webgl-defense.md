# 铁格塔防（`webgl-defense`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `webgl-defense` |
| name | 铁格塔防 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `heavy3d` |
| status | `ready` |
| version | `1.0.0` |
| packageSlug | `webgl-scene-defense` |
| packageKey | `—` |
| platformExampleIds | `webgl-defense-loop`, `webgl-sfx-kit`, `webgl-starter-assets` |
| heavy | `true` |

## 2. 用户价值

格子塔防：建塔/升级、波次刷怪、守住核心，本地最高波。

## 3. 范围与非目标

- **范围内**：固定路径、建塔升级、波次、铁币、核心生命、暂停。
- **非目标**：联机对战、多地图商店、完整英雄技能树。

## 4. 依赖宿主 API / 权限 / 网关

- Studio `allowHeavyProjects`；可选 vibrate；本地 `pocket-webgl-defense-*`。

## 5. 文件结构

`index.html` / `styles.css` / `main.js` + three / starterAssets / prettyPipeline / sfxAssets

## 6. 复制后行为与 storage 约定

- 键：`pocket-webgl-defense-bestWave`；预览 ephemeral。

## 7. 验收清单

- [x] 建塔→开波→击杀/漏怪→核心失守/再防
- [x] 最高波持久化
- [x] 无 THREE/WebGL 时显式报错
- [x] 横屏；安全区；无 emoji；自定义按钮
- [x] Iron Lattice 主题，与日光轨道区分

## 8. Studio Agent 参考要点

- `read_platform_example` → `webgl-defense-loop`

## 9. 已知缺口 / 下一优化点

- 仅一种塔；无减速/溅射分化

## 10. 实现波次与 changelog

- **波次**：A2 / Wave 6
- **changelog**：1.0.0 初版
