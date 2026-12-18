# 记一条（`demo-action-provide`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `demo-action-provide` |
| name | 记一条 |
| kind | `app` |
| tier | `simple` |
| source | `builtin` |
| domain | `platform` |
| status | `ready` |
| version | `1.1.0` |
| packageSlug | `demo-action-provide` |
| packageKey | `demo-action-provide` |
| platformExampleIds | `light-app-action-provide` |
| heavy | `false` |

## 2. 用户价值

加到应用库后，其它应用可以把一句送到这里。

## 3. 范围与非目标

- **范围内**：作为官方模板复制使用；教学「可供调用」与 `quickActions`。
- **非目标**：官方架上直接当个人应用长期写入；硬编码第三方 API Key；在沙箱臆造未注入的宿主 API。

## 4. 依赖宿主 API / 权限 / 网关

- `set_meta.quickActions`：`write` / 记一条
- 运行时：`zaoget.quickAction.consume()`
- 连接 id：复制后为 `pkg:demo-action-provide`
- 无需网关

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 复制 → 新 `PocketApp.id`，`messages: []`，`origin.type = official-copy`，`packageKey` 仍为 `demo-action-provide`
- 本地键 `zaoget-demo-action-provide-`；宿主 storage 按 appId 隔离
- 官方模板本体不持久化用户业务数据；预览 ephemeral

## 7. 验收清单

- [ ] 本页可记下句子
- [ ] 其它应用送来 `write` + `text` 时填入并记下
- [ ] 移动端安全区 / 触控目标可用
- [ ] 未注入 `quickAction` 时诚实说明
- [ ] 官方预览不落库

## 8. Studio Agent 参考要点

- 短 API：`read_platform_example` → `light-app-action-provide`
- 勿把本模板全文塞进 system prompt

## 9. 已知缺口 / 下一优化点

- 随波次打磨 UI 与边界用例

## 10. 实现波次与 changelog

- **波次**：B
- **changelog**：内置被调示例，稳定 `packageKey`
