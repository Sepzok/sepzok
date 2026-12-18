# 纸牌接龙（`solitaire-klondike`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `solitaire-klondike` |
| name | 纸牌接龙 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `boardGames` |
| status | `ready` |
| version | `1.0.0` |
| packageSlug | `solitaire-klondike` |
| packageKey | `—` |
| platformExampleIds | — |
| heavy | `false` |

## 2. 用户价值

经典 Klondike 接龙。复制后本机可用，官方模板层不落用户业务数据。

## 3. 范围与非目标

- **范围内**：单页本地主路径、空态、前缀存储、触控安全区。
- **非目标**：联机、账号同步、广告、商店内购。

## 4. 依赖宿主 API / 权限 / 网关

- 本地 `pocket-solitaire-klondike-*`；无网关、无密钥。

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 官方模板层不落用户业务数据
- 复制件：新 appId、前缀 localStorage
- 预览：ephemeral

## 7. 验收清单

- [x] 主路径可完成
- [x] 移动端安全区 / 触控 ≥44px
- [x] 保存失败诚实 toast
- [x] 官方预览不落库
- [x] 浅色主题；无 emoji 产品 UI；无裸 select
- [x] 浅底毡面牌桌

## 8. Studio Agent 参考要点

- 短单页本地工具/游戏；勿把整包塞进 system prompt。

## 9. 已知缺口 / 下一优化点

- 无云同步（有意）

## 10. 实现波次与 changelog

- **波次**：线上商业架
- **changelog**：1.0.0 初版
