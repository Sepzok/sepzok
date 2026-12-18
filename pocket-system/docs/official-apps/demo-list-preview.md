# 首页摘要（`demo-list-preview`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `demo-list-preview` |
| name | 首页摘要 |
| kind | `app` |
| tier | `simple` |
| source | `builtin` |
| domain | `platform` |
| status | `ready` |
| version | `1.1.0` |
| packageSlug | `demo-list-preview` |
| packageKey | `—` |
| platformExampleIds | `list-preview` |
| heavy | `false` |

## 2. 用户价值

添加到应用库后，首页这一行写当前状态。

## 3. 范围与非目标

- **范围内**：作为官方模板复制使用；教学/引导或平台能力演示。
- **非目标**：官方架上直接当个人应用长期写入；用 `description` / `set_meta` 塞运行时摘要。

## 4. 依赖宿主 API / 权限 / 网关

- platform-examples: `list-preview`
- 先添加到应用库；只从内置打开，首页不会出现这一行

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

- 短 API：`read_platform_example` → `list-preview`
- 勿把本模板全文塞进 system prompt

## 9. 已知缺口 / 下一优化点

- 随波次打磨 UI 与边界用例

## 10. 实现波次与 changelog

- **波次**：B
- **changelog**：补内置演示，写入使用说明「跟 Studio 说」
