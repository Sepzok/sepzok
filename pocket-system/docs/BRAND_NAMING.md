# 随造 · Sepzok 命名

对人、对内、对 Agent 都用这一套。不要另起称呼。

## 对照

| 用途 | 用这个 |
|------|--------|
| 中文产品 | 随造 |
| 英文产品 | Sepzok |
| 工程标识 | `sepzok`（`window.sepzok`、`.sepzok.json`、Java `app.sepzok.runtime`）；安装包只 `com.sepzok.app` |
| 吉祥物中文 | 包包 |
| 吉祥物英文 | Popal |
| 立体模块（对人） | Quoin / 立体 |
| Play（对人） | 做游戏 |
| 画素材 | 画素材 |
| 方块世界（对人） | 方块世界 / Voxel |
| 产品 logo | 官网 icon（`/favicon.svg`） |

口语：随造账号、随造云、随造服务、随造键盘、随造听写。首页点吉祥物写「点包包」。

产品 logo 是官网网站 icon。包包组件和字标不是 logo，不要用它们填登录 / 邀请品牌位。

仓库目录名 `pocket-system` 本期不改（GitHub 远程以后另开）。本仓目录是 `vendor/sepzok-draw`、`vendor/sepzok-samples`。方块世界引擎不在本仓。CloudBase 函数名、PG 表、本机树、Downloads / 投屏头按 `IDENTIFIER_RENAME.md` 分期换；当前工程契约写出 `sepzok`，读入仍认上一版工程标识。HTTP 对外仍 `/v1`。安装包只 `com.sepzok.app`。上一完整包的更新通道已冻结，tip 不再上传。

再换 `window.*` / 扩展名 / 包名时走 `IDENTIFIER_RENAME.md`（波次、单向读旧名、不要动的清单、历史案例）。

## 不要用

口袋、口袋AI、Pocket、Pocket AI。造格、ZaoGet、Suizao、Sepzap（上一版招牌）。不要在界面解释改名。工程契约用 `sepzok`，不要把 `sepzap` / `zaoget` 写进人话或新注入的 `window.*`。安装包 applicationId 只 `com.sepzok.app`。上一完整包名与它的更新通道已冻结，见 `DISTRIBUTION.md`。

口信、开口不是旧称，保留。

轻应用、官方模板、商店简介、以及 Agent 会抄进轻应用的可见文案，不要写第三方具体品牌（微信、WeChat、OpenClaw）。宿主 chrome 的 class / 文件名也不要用第三方品牌（不要 `wechat-*` 这类前缀）。第三方连接器不是宿主设置项，用轻应用加通用能力（`requestedCapabilities`、`sepzok.connections`、`acceptScan`、`getApiBase()`）添加。设置里教用户打开某个外部应用才能完成的步骤，可以写那个应用的名字，但微信 / OpenClaw 不再作为产品设置页。协议路径、`kind`、包 slug 先按标识档案分期改。

## 吉祥物

品类叫吉祥物。对人不要说「品牌角色」。出处和 slogan 见 [`BRAND_POPAL.md`](BRAND_POPAL.md)。运行时字段用 `mascot` / `ui.mascot`。
