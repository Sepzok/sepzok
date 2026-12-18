# 电脑会话（`openclaw-weixin`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `openclaw-weixin` |
| name | 电脑会话 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `platform` |
| status | `ready` |
| version | `1.4.0` |
| packageSlug | `openclaw-weixin` |
| packageKey | `pocket.openclaw-weixin` |
| platformExampleIds | `openclaw-weixin-channel` · `connections-reuse` · `cloud-api-base` · `media-pick` |
| heavy | `false` |

## 2. 用户价值

电脑上开着助手时，在随造里打开这个应用就能跟它聊。扫登录码或把码贴进来即可，设置里没有单独一项。

## 3. 范围与非目标

- **范围内**：对准 OpenClaw 登录码实时识码（或粘贴 JSON）；经 `/v1/openclaw-weixin/*` 收发文字；配对后写入宿主 `pocket.connections`（kind `openclaw`），口信等应用可接着用；拍照/相册选图在会话里本地展示。
- **非目标**：代替腾讯微信扫真微信码；在轻应用里跑 OpenClaw Agent；硬编码云密钥；把整张图片推到桌面 OpenClaw（通道仍发文字）。

## 4. 依赖宿主 API / 权限 / 网关

- 扫码：优先 `pocket.media.scanQr`（宿主实时取景）。相册/拍照兜底 `pocket.media.pick({ purpose: 'display' })`（宿主插件「相册与拍照」/ `pocket-media`）。会话里点「图片」先选拍照或相册，常见照片大小不按 4MB 拒掉。
- 识码：宿主实时扫用 jsQR（没有 `BarcodeDetector` 也能扫）。相册兜底仍走本机 `BarcodeDetector`；没有识码能力时粘贴 JSON。
- 沙箱 `fetch` 打 CloudBase（Origin: null 已对通道路径放行）。线上根优先取登录码里的地址，否则用宿主 `pocket.cloud.getApiBase()`。**不要让用户填连接地址。**
- 电脑上的 OpenClaw 仍须把 `channels.openclaw-weixin.baseUrl` 指到 Sepzok 云根（设置里可复制，不是轻应用里填）。

## 5. 文件结构

`index.html` / `styles.css` / `parseQr.js` / `main.js`

## 6. 复制后行为与 storage 约定

- 本地键前缀 `pocket-openclaw-weixin-`
- 官方模板本体不持久化用户业务数据到云端以外的通道会话

## 7. 验收清单

- [ ] 已登录线上服务时，对准登录码即可连上（不必先拍照存图），无需填连接地址
- [ ] 未登录时提示去设置登录；完整登录码自带地址时仍可连
- [ ] 应用里发的字，电脑上的 OpenClaw 能收到；回复能回到应用
- [ ] 拍照 / 相册能选出图片并出现在会话气泡里

## 8. Studio Agent 参考要点

- 短 API：`read_platform_example` → `openclaw-weixin-channel`、`cloud-api-base`、`media-pick`
- 勿把本模板全文塞进 system prompt

## 9. 已知缺口 / 下一优化点

- 通道仍只传文字（本地气泡可带图；发给 OpenClaw 的是说明或「[图片]」）
- CloudBase 空轮询默认 hold 约 15s（上限 25s，低于插件默认 35s HTTP 超时）。更长的 hold 会按 SCF 时长计费，客户端超时后还会在别的实例上叠请求。插件会立刻重连，所以调用频率等于这次 hold。只有环境变量显式分闲/忙时才切换 hold。
- 电脑轮询默认关。关掉后接口回 `ret/errcode -14`。对方电脑上的 OpenClaw 若仍每 2 秒重试，网关须保留禁用的更长路径 `/pocket-api/ilink/bot/getupdates`（`GATEWAY_ROUTE_DISABLED`），请求到不了云函数。以后要再开电脑轮询：**删掉**这条更长路径（让请求回到 `/pocket-api`），不要只启用它（剥路径后会 404），再在 Ops 打开开关。紧急也可用环境变量 `CLOUD_OPENCLAW_WEIXIN_GETUPDATES=0`，改完须重新部署

### 桌面侧对接踩坑记录（2026-08-20 实测）

以下问题出现在**电脑上的 OpenClaw 侧**，非轻应用侧，但影响连通体验：

- **插件登录不读配置的 baseUrl**：`openclaw-weixin` 插件在账号未注册时，登录逻辑回退 `DEFAULT_BASE_URL`（ilinkai.weixin.qq.com），不读 `channels.openclaw-weixin.baseUrl`。需扫码拿到 `bot_token` 后**手工写账号文件**（`~/.qclaw/openclaw-weixin/accounts/<ilink_bot_id>.json`，含 token/baseUrl/userId）并写 `accounts.json` 索引，重启 gateway 生效。
- **agent 上下文跑不了 `openclaw channels login`**：被 OpenClaw 安全策略拦截（interactive login 命令）。替代：直接 curl 探测/配对接口（`get_bot_qrcode` / `get_qrcode_status`），再手工写账号文件。
- **LaunchAgent 缺 QCLAW_LLM env 导致 LLM 回复失败**：gateway 以 LaunchAgent 运行时若无 `QCLAW_LLM_BASE_URL`/`QCLAW_LLM_API_KEY`，qclaw-llm-provider 远程模型发现失败（日志 `Invalid URL`），Sepzok 会话报 `Unknown model: qclaw/pool-*`。修复：写 `~/.qclaw/.env`（官方 durable env 源）+ `openclaw gateway install --force` 重建服务 env + 重启 gateway。注意 install --force 可能变更 gateway 端口。
- 完整排查流程见 workspace：`pocket-openclaw-weixin-guide-20260820.md`。

## 10. 实现波次与 changelog

- **波次**：线上通道
- **changelog**：1.4.0 配对后写入宿主连接簿，口信等应用可接着用；1.3.0 轻应用不再填连接地址，线上根走登录码或宿主
