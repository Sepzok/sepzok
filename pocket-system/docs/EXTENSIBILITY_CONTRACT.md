# 可扩展物契约

给 Agent / PR / 发布门禁用。不是商店，也不上设置页当说明。对人怎么称呼见 [CONTENT_TAXONOMY.md](CONTENT_TAXONOMY.md)。

各物继续用自己的 `format`。本文件认领 **谁负责权限、兼容、恶意、迁移、停更**，并指向投影层 [`src/lib/extensibility/`](../src/lib/extensibility/)。

## 对照

没有官方插件市场时，缺的是统一规则，不是再开一个货架。Sepzok 发现页不是商店；宿主可执行第三方 `entry`（E3）保持延期，见 [HOST_PLUGINS.md](HOST_PLUGINS.md)。

内部仍有同一类裂缝：多套元数据、发布前检查各写各的、诊断码不共享、迁移与停更无人认领。契约层做 **只读投影 + 可执行检查 + 诊断码**；安装走 `parsePackage` → `installOrUpdateFromPackage`（含版本比较与派生 key 认回）。不改落盘 `format`，不改附近互传协议。

## 谁负责

| 问题 | 负责人 | 规则 |
|------|--------|------|
| 权限 | 该 kind 的解析层 | 宿主：E2 `permissions[]` 白名单。轻应用：`requestedCapabilities` + 网关 grant。Harness：工具白名单，禁 `entry`。能力包：无密钥 draft，凭证只进本机网关。素材/约束：无宿主 `apply()` |
| 兼容 | `minAppVersion` 或 `versionPolicy: app-shipped` | L2 远程包必须有 `minAppVersion`。随应用发版的 catalog（官方插件、能力包、官方 harness）标 `app-shipped`。场景依赖继续用 `packageVersion` + `versionRange` |
| 恶意 | 信任边界 | 用户包只走打开文件 / 附近互传 / 剪贴板。电脑本地桌面（`npm run dev`）发到手机也是附近互传，不是投屏。禁止 URL 拉包。宿主不加载第三方 `entry`。轻应用停在 iframe 沙箱 |
| 旧版迁移 | 身份键 + 版本比较 | 轻应用身份：`packageKey` > `presetId`。同一 `identityKey` 只留一份：较新覆盖，较旧不覆盖。官方 copy 用 `origin.templateVersion`。素材/约束 remote overlay，hard 层不可被削弱。禁止静默换 format |
| 停更 | `lifecycle.status` | `active` / `deprecated` / `unmaintained`，可选 `successorId`。官方 builtin 可离线继续用。cloud-only 无缓存则显式失败。用户已装内容不自动删 |

## 两套键

- **Pick catalog `id`**：附近互传点选本机已装实例，用运行时 `app.id`。不是货架身份。
- **契约 `identityKey`**：导入/去重/官方目录用 `packageKey` > `presetId` > 稳定 `id`。官方检查禁止把运行时实例 `app.id` 当成目录身份。

## 再传与多版本

安装与「打开文件」同一条：`parsePackage` → `installOrUpdateFromPackage`。电脑本地桌面与手机互传也走这条，不是投屏里的文件互传。同一身份按 `decideIncomingPackApply`：较新或相同覆盖，较旧不覆盖。备份 / 修复走 `replaceExisting`，不比较版本。

导出补的 `zaoget.user.{该应用 id}`：对端装回时，若本机这条还没有 `packageKey`，按派生 key 认回原条，不新开一份。本机已经写了别的 `packageKey`（社区 / 官方）则不按派生 key 盖。

目标（一条用户路径，不做「留两个版本」开关）：

- 同一 `identityKey`：传入 ≥ 已装 → 覆盖；传入 < 已装 → 保持已装（`ext.version_stale`）。对人只说「已经是更新的」或「已更新」。
- 没有 `identityKey`：仍新开一条，记 `identity_weak`。官方模板必须有稳定身份。
- 要两份并存：换 `packageKey`（分叉）。
- 本机低于 `minAppVersion`：不装（`ext.missing_min_app`）。

`compareExtPackVersion`：两边都缺版本 → `incomparable`，不得当成相等后覆盖。

## 投影

[`src/lib/extensibility/types.ts`](../src/lib/extensibility/types.ts) 的 `ExtContractRow`。Wave 1：`host-plugin` · `light-app` · `asset-kit` · `agent-constraints` · `studio-harness` · `capability-package`。Wave 2 只占 kind：`skin` · `scene` · `actor-2d` · `mascot` · `art-media`。

发布前：`checkExtContract` / `checkOfficialExtensibility`，入口 `npm run lint` → `scripts/check-extensibility-contract.mjs`。

## 社区能交什么

没有插件市场。用户包只走打开文件、剪贴板、系统分享、附近互传。电脑本地桌面（`npm run dev`）发现页把库里的轻应用发到手机，也是同一条附近互传，不是投屏。下面两种可以按字段做；其它 kind 不是社区投稿通道。

本地检查一份 JSON（有 error 则退出码 1）：

```bash
node --import ./scripts/register-ts-resolve.mjs --experimental-strip-types \
  scripts/check-extensibility-contract.mjs path/to/pack.json
```

不传路径时仍扫官方 catalog（`npm run lint`）。

### 轻应用 `pocket-app`

必填：`format`, `version: 1`, `app.name`, `app.files`。

规范身份（再传才是更新，而不是再装一份）：

- `app.packageKey`：稳定字符串，如 `community.journal`
- `app.packageVersion`：`x.y.z`（如 `1.0.0`）。同一 key 只留一份：版本更新或相同则覆盖，更旧的不覆盖

从 Studio / 应用库导出时，若缺这两项，会写成 `zaoget.user.{该应用 id}` 和 `1.0.0`。自己改 JSON 时请保留 key，升版本只加 `packageVersion`。

```json
{
  "format": "zaoget-app",
  "version": 1,
  "exportedAt": "2026-08-30T00:00:00.000Z",
  "app": {
    "name": "手帐",
    "description": "",
    "entry": "index.html",
    "files": { "index.html": "<!doctype html><html><body>ok</body></html>" },
    "packageKey": "community.handbook",
    "packageVersion": "1.0.0",
    "requestedCapabilities": []
  }
}
```

`requestedCapabilities` 里 `pocket-*` 连接名必须是已有宿主连接（如 `pocket-llm`）。自定义网关连接可以用自己的 `connectionId`。不要写可执行宿主 `entry`。

### 创作方式 `zaoget-studio-harness`

设置 → 开发者选项 → 创作方式 → 从文件加入。完整字段和禁 `entry` 见 [studio-harness.md](studio-harness.md)。`workspace` 只能是 `light-app` 或 `page`。工具名必须是官方白名单。

### 不由此通道投稿

- 宿主插件可执行代码（E3 延期）。Gateway 只收声明式清单，见 [HOST_PLUGINS.md](HOST_PLUGINS.md)
- 素材包、约束包、能力包：官方构建 / 本机网关模板
- 外观 / 场景 / 2D 角色 / 吉祥物：各有自己的 `format`，打开文件即可，本波不强制过契约检查

## 不做

- 官方插件市场、发现货架、「能力架」UI
- E3 签名可执行宿主插件
- 改开机三级、升协议版本
- 改 `window.zaoget.*` / `set_meta` / 附近互传协议
- 把 pick 的 `app.id` 改成 `packageKey`
- 本波收紧用户 `parsePackage` / 安装失败态
