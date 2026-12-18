# 日光轨道（`webgl-runner`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `webgl-runner` |
| name | 日光轨道 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `heavy3d` |
| status | `ready` |
| version | `1.0.0` |
| packageSlug | `webgl-scene-runner` |
| packageKey | `—` |
| platformExampleIds | `webgl-runner-loop`, `webgl-sfx-kit`, `webgl-starter-assets` |
| heavy | `true` |

## 2. 用户价值

三轨无尽跑酷：换道、跳跃、障碍与晶币，本地最高距离。

## 3. 范围与非目标

- **范围内**：三轨、跳跃、程序化障碍/晶币、暂停、最高距离、黄昏天空盒。
- **非目标**：联机排行榜、完整角色蒙皮商店、关卡编辑器。

## 4. 依赖宿主 API / 权限 / 网关

- Studio `allowHeavyProjects`；可选 `pocket.device.vibrate`；本地 `pocket-webgl-runner-*`。

## 5. 文件结构

`index.html` / `styles.css` / `main.js` + `lib/three.min.js` / starterAssets / prettyPipeline / sfxAssets

## 6. 复制后行为与 storage 约定

- 键：`pocket-webgl-runner-bestDist`；预览 ephemeral。

## 7. 验收清单

- [x] 换道/跳跃可玩主循环
- [x] 撞障结束与再跑；最高距离持久化
- [x] 无 THREE/WebGL 时显式报错
- [x] 横屏 preferredOrientation；安全区 HUD
- [x] Solar Rail 主题，与水晶庭院区分
- [x] 无 emoji；自定义按钮

## 8. Studio Agent 参考要点

- `read_platform_example` → `webgl-runner-loop`

## 9. 已知缺口 / 下一优化点

- 未接蒙皮角色（圆柱代理）

## 10. 实现波次与 changelog

- **波次**：A2 / Wave 6
- **changelog**：1.0.0 初版
