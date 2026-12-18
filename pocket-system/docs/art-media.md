# Sepzok Art Media（Ops 美术资源库）

Ops/Admin 可写的**散美术资源**通道（图 / 音 / 模型），与 [`asset-kits.md`](./asset-kits.md) 的 UMD kit **并行、不互相替代**。

## 用途

- 运营在 `/ops/` 或自托管 `/admin/` 的「美术资源」页上传、预览、删除。
- Studio Agent：`list_art_media` → `ensure_art_media` 写入工作区 `assets/{id}.{ext}`（内容为 **data URL**）。
- 公开只读：`GET /v1/art-media`、`GET /v1/art-media/:id/blob`。

程序化 / CC0 包仍走 `list_asset_kits` / `ensure_asset_module`。

## 存储

| 模式 | 元数据 | Blob |
| --- | --- | --- |
| CloudBase `nosql` | 集合 `pocket_art_media` | CloudBase Storage `art-media/{id}.{ext}`，或 `cloudPath` 为公开 `https://`（静态托管） |
| 自托管 `file` | `{dataDir}/art-media/index.json` | `{dataDir}/art-media/files/{id}.{ext}` |
| 测试 `memory` | 进程内 | 进程内 |

单文件上限 **32 MiB**。云函数 HTTP 直出仍约 6MB：超过 **5.5 MiB** 时 `GET /v1/art-media/:id/blob` **302** 到 CloudBase Storage 临时链；自托管 file/memory 无跳转地址则 413。允许 MIME：`image/png|jpeg|webp|gif|svg+xml`、`audio/mpeg|wav|ogg`、`model/gltf-binary`（`.glb`）、`model/gltf+json`（`.gltf`）。

Ops「预览」：图/音用公开 blob 地址；`.glb` / `.gltf` 用 Three.js 画布（拖拽旋转），不再下载了事。

FBX（如 Microsoft Rocketbox，MIT）须本机转成 glb 再上传：`npm run art-media:fbx -- path/to.fbx` 或 `npm run art-media:fbx -- --rocketbox Male_Adult_01`。转换器是 Facebook FBX2glTF，官方 TGA 会压成 JPEG/PNG 再打进 glb。不在云函数里跑。本页 JSON 上传大约只能传 4MB；更大的文件走 Storage 收录。

CloudBase **不**把素材正文写进函数包（与官方应用包只读策略一致）；可写路径对齐用户应用备份。

## Admin API

需 Ops Key（BaaS）或 Admin JWT（自托管）：

- `GET /v1/admin/art-media`
- `PUT /v1/admin/art-media/:id` — JSON：`mime`、`bodyBase64`、可选 `title` / `description` / `tags`
- `GET /v1/admin/art-media/:id/blob`
- `DELETE /v1/admin/art-media/:id`
- `GET /v1/admin/asset-kits` — 同页只读列出部署时的 zaoget-asset-kit catalog；点「查看」加载模块并预览图/音；`props-kit` / `env-kit` / `enemy-kit` / `character-kit` 为 Three.js 画布预览

`/health` 含 `artMediaWritable: true`（通道设计为可写；nosql 缺 Storage 时写操作显式 501）。

## Agent / 运行时

- 工具：`list_art_media`、`ensure_art_media`
- 平台示例：`art-media-ensure`
- **srcdoc 禁相对 `./assets/*.png`**：ensure 写入的是 data URL 文本；轻应用须 `read_file` 后赋给 `img.src` / loader，勿臆造相对路径。

## 部署

CloudBase：需已开通 Storage；集合 `pocket_art_media` 可在首次写入时由服务端 ensure（与备份集合同模式）。部署步骤在线上服务仓的部署说明里。
