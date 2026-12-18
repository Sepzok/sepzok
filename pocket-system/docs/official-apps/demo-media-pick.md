# 相册与拍照演示（`demo-media-pick`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `demo-media-pick` |
| name | 相册与拍照演示 |
| kind | `app` |
| tier | `simple` |
| source | `builtin` |
| domain | `platform` |
| status | `ready` |
| version | `1.1.0` |
| packageSlug | `demo-media-pick` |
| packageKey | `—` |
| platformExampleIds | `media-pick` |
| heavy | `false` |

## 2. 用户价值

用系统相机或相册选图，预览尺寸。常见手机照片可以直接用，不会被 4MB 模型上限挡掉。

## 3. 范围与非目标

- **范围内**：`pocket.media.pick` 的拍照 / 相册 / 多选；行动表；桌面预览用同手势 file input。
- **非目标**：把图发给官方对话（那是 `purpose: 'llm'` / 识图演示）；真微信发图。

## 4. 依赖宿主 API / 权限 / 网关

- `pocket.media.pick({ source, maxCount, purpose: 'display' })`
- 能力：`pocket-media` / 宿主插件「相册与拍照」
- 相册不要 `media_images`；拍照才要相机权限

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 复制 → 新 `PocketApp.id`，前缀 `pocket-demo-media-pick-`
- 只记选图摘要，不把整张 data URL 写入 localStorage
- 官方预览 ephemeral

## 7. 验收清单

- [ ] 安装版打开系统相机 / 相册
- [ ] 约 4MB 的常见照片不被拒绝
- [ ] 桌面预览打开文件选择，不假装宿主桥已注入
- [ ] 移动端安全区 / 触控目标可用

## 8. Studio Agent 参考要点

- 短 API：`read_platform_example` → `media-pick`
- 默认 `purpose: 'display'`；发给模型才用 `llm`

## 9. 已知缺口 / 下一优化点

- 尚未把拍照结果写入系统相册（`saveToAlbum`）

## 10. 实现波次与 changelog

- **波次**：B
- **changelog**：相册/拍照能力与 4MB 用途拆分后的内置演示
