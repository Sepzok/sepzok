# 联网搜索（`demo-web-search`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `demo-web-search` |
| name | 联网搜索 |
| kind | `app` |
| tier | `simple` |
| source | `builtin` |
| domain | `platform` |
| status | `ready` |
| version | `1.1.0` |
| packageSlug | `demo-web-search` |
| packageKey | `—` |
| platformExampleIds | `web-search` |
| heavy | `false` |

## 2. 用户价值

登录后搜一下网上的说法。没登录或没允许时会说明。

## 3. 范围与非目标

- **范围内**：作为官方模板复制使用；教学/引导或平台能力演示。
- **非目标**：官方架上直接当个人应用长期写入；硬编码搜索 API Key；让用户填随造云地址。

## 4. 依赖宿主 API / 权限 / 网关

- platform-examples: `web-search`
- `requestedCapabilities`: `pocket-web` / `web_search` · `news_headlines`
- 未登录与未授权用同一套失败语气

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 复制 → 新 `PocketApp.id`，`messages: []`，`origin.type = official-copy`
- 本地键使用应用前缀；宿主 storage 按 appId 隔离
- 官方模板本体不持久化用户业务数据；预览 ephemeral

## 7. 验收清单

- [ ] 主路径可完成（或诚实空态）
- [ ] 移动端安全区 / 触控目标可用
- [ ] 无网关 / 无权限时不假装成功
- [ ] 官方预览不落库

## 8. Studio Agent 参考要点

- 短 API：`read_platform_example` → `web-search`
- 勿把本模板全文塞进 system prompt

## 9. 已知缺口 / 下一优化点

- 随波次打磨 UI 与边界用例

## 10. 实现波次与 changelog

- **波次**：B
- **changelog**：补内置演示，写入使用说明「跟 Studio 说」
