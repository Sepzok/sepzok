# 店招（`weixin-desk`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `weixin-desk` |
| name | 店招 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `journalLife` |
| status | `ready` |
| version | `1.1.2` |
| packageSlug | `weixin-desk` |
| packageKey | `pocket.weixin-desk` |
| platformExampleIds | `weixin-desk-cloud` · `cloud-api-base` · `share-send` · `ai-chat-oneshot` · `list-preview` |
| heavy | `false` |

## 2. 用户价值

布置一张店卡，把链接发出去。客人不用装随造也能留言；店主在随造里回。店招在已认领的 peer 上，先登录线上服务；不代收付款。

## 3. 范围与非目标

- **范围内**：已认领的 peer 上 `/v1/weixin-desk` 开店、改店卡、条目、来件、回复；客人页 `/v1/weixin-desk/g/:slug` 可在浏览器打开；分享链接；可选 AI 起草；首页一行摘要。
- **非目标**：官方线上服务开店；宿主设置里的关店留言；代收付款；硬编码云密钥；把整张店卡塞进 system prompt；让用户填随造云地址。官方旧店只读，运营在 Ops「店招」查看。

## 4. 依赖宿主 API / 权限 / 网关

- 云：`fetch` 打已登录的已认领 peer（Origin: null 已对 `/v1/weixin-desk/*` 放行）。线上根由宿主 `pocket.cloud.getApiBase()` 注入。官方根会回 `shop_selfhost_only`，下一步是登录线上服务。**不要让用户填地址。** 店主令牌存在本机 `pocket-weixin-desk-*`。首次只问店名再开店；已有令牌则恢复。恢复失败（网络）不新开店、不覆盖令牌。
- 分享：`pocket.share.send`；没有分享时复制链接。
- 起草：`pocket.ai.chat`（`requestedCapabilities: pocket-llm / chat_completions`）。没有对话桥时自己写。
- 摘要：`pocket.listPreview.set`（本机字段，不进包）。
- 来件提醒：有 `pocket.remind` 且已授权时才调度。

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 官方模板层不落用户业务数据
- 复制件：新 appId；本机只存店主令牌
- 预览 / 未登录：诚实提示去设置登录，不出现地址栏；预览不会自动 POST 开店
- 客人留言存在 CloudBase `pocket_weixin_desk`

## 7. 验收清单

- [ ] 已登录线上服务时首次只填店名即可开店，无需填地址；再打开恢复原店
- [ ] 未登录时只提示去设置登录，没有地址栏
- [ ] 浏览器打开客人页可留言；随造来件能看到并回复
- [ ] 无分享时复制链接；无 AI 时诚实提示
- [ ] 官方预览不乱开店
- [ ] 浅色主题；无 emoji 产品 UI；无裸 select

## 8. Studio Agent 参考要点

- 短 API：`read_platform_example` → `weixin-desk-cloud`、`cloud-api-base`、`share-send`、`ai-chat-oneshot`、`list-preview`
- 勿把本模板全文塞进 system prompt

## 9. 已知缺口 / 下一优化点

- 不接微信支付（有意）
- 店招来件只走本应用云通道，不另开宿主会话插件
- 丢本机店主令牌即丢管理权，需重新开店

## 10. 实现波次与 changelog

- **波次**：线上商业架
- **changelog**：1.0.0 初版；1.1.0 打开即用，线上根走宿主，不再填地址；1.1.1 首次问店名，恢复失败不新开店
