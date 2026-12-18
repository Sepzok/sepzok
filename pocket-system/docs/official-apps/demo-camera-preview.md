# 实时开镜（`demo-camera-preview`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `demo-camera-preview` |
| name | 实时开镜 |
| kind | `app` |
| tier | `simple` |
| source | `builtin` |
| domain | `platform` |
| status | `ready` |
| version | `1.0.0` |
| packageSlug | `demo-camera-preview` |
| packageKey | `—` |
| platformExampleIds | `camera-preview` |
| heavy | `false` |

## 2. 用户价值

看实时画面。本机有相机就用本机；没有时可选一台已连上的我的设备，对面点允许后看到画面。

## 3. 范围与非目标

- **范围内**：`sepzok.camera.start` / `subscribe` / `stop`；前置 / 后置；本机与我的设备同意后的帧。
- **非目标**：拍一张静图（`demo-media-pick`）；找脸 / 物体框（`sepzok.detect`）。

## 4. 依赖宿主 API / 权限 / 网关

- `sepzok.camera`（能力 `sepzok-camera` / `camera_preview`）
- 本机开镜要相机权限；对端要在设置里打开分享麦克风和相机，并点允许

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 复制 → 新应用 id，前缀 `sepzap-demo-camera-preview-`
- 不把画面写入 localStorage
- 官方预览 ephemeral

## 7. 验收清单

- [ ] 本机有相机：开始预览能看到画面，结束预览停掉
- [ ] 本机无相机、另一台安卓已分享并允许：能选设备并看到画面
- [ ] 勿 iframe `getUserMedia`
- [ ] 移动端安全区 / 触控目标可用
