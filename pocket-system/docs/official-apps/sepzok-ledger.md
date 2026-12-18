# 记账（`sepzok-ledger`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `sepzok-ledger` |
| name | 记账 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `finance` |
| status | `ready` |
| version | `2.1.0` |
| packageSlug | `sepzok-ledger` |
| packageKey | `—` |
| platformExampleIds | `ai-chat-oneshot` · `local-storage-prefix` · `share-send` · `list-preview` |
| heavy | `false` |

## 2. 用户价值

记收支、翻月看按日流水、改分类与导出本月文本。复制后本机可用，官方模板层不落用户业务数据。

## 3. 范围与非目标

- **范围内**：单页本地主路径、记/改/删、补记日期、翻月、分类增删改、导出文本、空态、前缀存储、触控安全区。
- **非目标**：账户、转账、月预算、分类占比、联机、账号同步、广告、商店内购。

## 4. 依赖宿主 API / 权限 / 网关

- 本地 `pocket-ledger-*`；无网关、无密钥。
- 导出优先 `pocket.share.send`；预览或无分享时复制剪贴板，不装成功。
- 记/改/删/清空后用 `pocket.listPreview` 推最近一笔到首页列表副标题（本机字段，不进包）。

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 官方模板层不落用户业务数据
- 复制件：新 appId、前缀 localStorage（`pocket-ledger-rows`、`pocket-ledger-meta`）
- 预览：ephemeral
- 旧副本仅有 `rows`、无 `meta` 时写入预置分类，不改写未知旧分类名

## 7. 验收清单

- [x] 主路径可完成
- [x] 移动端安全区 / 触控 ≥44px
- [x] 保存失败诚实 toast
- [x] 官方预览不落库
- [x] 浅色主题；无 emoji 产品 UI；无裸 select
- [x] 无 share 时导出走剪贴板

## 8. Studio Agent 参考要点

- `local-storage-prefix`、`share-send`、`list-preview`；短单页本地工具；勿把整包塞进 system prompt。

## 9. 已知缺口 / 下一优化点

- 无账户 / 预算（有意，本波次不做第二款账本）

## 10. 实现波次与 changelog

- **波次**：线上架
- **changelog**：2.0.0 改名记账；翻月、改账、补记、分类、导出。后随内置架精简软搬到线上架。
- 2.1.0 仅点击分析时将当月收入与支出合计交给 AI，不发送备注或逐笔流水。
