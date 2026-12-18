# 口信（`weixin-chat`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `weixin-chat` |
| name | 口信 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `journalLife` |
| status | `ready` |
| version | `1.3.0` |
| packageSlug | `weixin-chat` |
| packageKey | `pocket.weixin-chat` |
| platformExampleIds | `weixin-chat-cloud` · `openclaw-weixin-channel` · `connections-reuse` · `cloud-api-base` · `share-send` · `media-pick` · `list-preview` · `local-storage-prefix` · `mobile-safe-layout` |
| heavy | `false` |

## 2. 用户价值

随造里的即时通讯：信匣、气泡、邀请码。可接通电脑上的助手，邀请别人一起聊。把链接发出去，对面不用装随造也能回。消息存在 CloudBase。原来的「电脑会话」轻应用仍是一对一通道，不会被口信替换。口信属于随造服务（官方房间），不是自建店招。

## 3. 范围与非目标

- **范围内**：`/v1/weixin-chat` 建身份、开房间、加入、发消息、轮询（官方切流后走 hold）；扫 OpenClaw 登录码开一个可邀请的 OpenClaw 房间；客人页 `/v1/weixin-chat/g/:code` 可在浏览器打开；分享邀请；首页一行摘要。
- **非目标**：代替原来的电脑会话轻应用（`openclaw-weixin` 仍保留）；店招来件（`weixin-desk`，走我的服务）；音视频通话；朋友圈；仿冒聊天软件界面；把口信迁到自建。

## 4. 依赖宿主 API / 权限 / 网关

- 云：`fetch` 打线上根（Origin: null 已对 `/v1/weixin-chat/*` 放行）。官方切流后 `/v1/weixin-chat` 走 hold，数据仍是同一套 NoSQL。线上根由宿主 `pocket.cloud.getApiBase()` 注入（官方构建已带；自建用设置里已填的那条）。**不要让用户填地址。**
- 身份令牌存在本机 `pocket-weixin-chat-*`。打开即自动建「过客」，可在「我」里改称呼。
- OpenClaw：已配对时用 `pocket.connections`（kind `openclaw`）接着开房间；否则扫码优先 `pocket.media.scanQr`，相册/拍照兜底 `pocket.media.pick`。房间只存绑定标记，不把 OpenClaw 令牌给客户端。
- 分享：`pocket.share.send`；没有分享时复制链接。
- 摘要：`pocket.listPreview.set`（本机字段，不进包）。

## 5. 文件结构

`index.html` / `styles.css` / `parseQr.js` / `main.js`

## 6. 复制后行为与 storage 约定

- 官方模板层不落用户业务数据
- 复制件：新 appId；本机只存身份令牌
- 预览 / 未登录：诚实提示去设置登录，不出现地址栏
- 消息存在 CloudBase `pocket_weixin_chat`

## 7. 验收清单

- [ ] 已登录线上服务时打开即进信匣，无需填地址或称呼
- [ ] 发起会话得到邀请链接；另一身份加入后能互发气泡
- [ ] 扫 OpenClaw 登录码可开一场口信房间；邀请别人后大家都能跟 OpenClaw 聊
- [ ] 电脑会话已连上时，口信可用已经连上的连接开房间，不必再扫码
- [ ] 原来的电脑会话轻应用仍可单独一对一收发
- [ ] 浏览器打开客人页可进场发言
- [ ] 无分享时复制链接
- [ ] 未登录时只提示去设置登录，没有地址栏
- [ ] 浅色主题；无微信绿；无 emoji 产品 UI；无裸 select
- [ ] 对外名称是口信，不是邻信，文案不写「仿微信」

## 8. Studio Agent 参考要点

- 短 API：`read_platform_example` → `weixin-chat-cloud`、`openclaw-weixin-channel`、`connections-reuse`、`cloud-api-base`、`share-send`、`media-pick`、`list-preview`、`mobile-safe-layout`
- 勿把本模板全文塞进 system prompt
- 勿与 `weixin-desk` 混用同一套路径；口信电脑助手房间走 `/v1/weixin-chat/rooms` 的 `openclawQrcode` 或已配对的 `openclawUserToken`，一对一仍走 `/v1/openclaw-weixin/*`

## 9. 已知缺口 / 下一优化点

- 短轮询，不是长连接（云函数超时限制）
- 丢本机身份令牌即丢此设备上的会话入口，须重新进入并再加入邀请
- 不做音视频、红包、朋友圈

## 10. 实现波次与 changelog

- **波次**：线上商业架
- **changelog**：1.3.0 可用电脑会话已配对的连接开房间；1.2.1 打开即见信匣或离线说明，不再等身份接口才露出舞台；1.2.0 改名口信并做商业细节（信匣查找、这场成员、时间分层）；1.1.0 可开电脑助手房间并邀请一起聊；1.0.0 初版
