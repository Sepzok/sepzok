# 调用记一条（`demo-action-invoke`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `demo-action-invoke` |
| name | 调用记一条 |
| kind | `app` |
| tier | `simple` |
| source | `builtin` |
| domain | `platform` |
| status | `ready` |
| version | `1.1.0` |
| packageSlug | `demo-action-invoke` |
| packageKey | `—` |
| platformExampleIds | `light-app-action-invoke` |
| heavy | `false` |

## 2. 用户价值

把一句送到「记一条」。先把对方加到应用库。

## 3. 范围与非目标

- **范围内**：作为官方模板复制使用；教学调用已装轻应用动作。
- **非目标**：流式调用；硬编码 `light:` uuid；官方架上直接当个人应用长期写入。

## 4. 依赖宿主 API / 权限 / 网关

- `requestedCapabilities`：`pkg:demo-action-provide` / `write`
- 运行时：`zaoget.capability.invoke(connectionId, name, args)` 一次性
- 须用户授权；无需网关

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 复制 → 新 `PocketApp.id`，`messages: []`，`origin.type = official-copy`
- 本地键 `zaoget-demo-action-invoke-`；宿主 storage 按 appId 隔离
- 官方模板本体不持久化用户业务数据；预览 ephemeral

## 7. 验收清单

- [ ] 对方已加到应用库且已授权时可送达
- [ ] 对方未安装或未授权时说明下一步
- [ ] 不调用 `invokeStream`
- [ ] 移动端安全区 / 触控目标可用
- [ ] 官方预览不落库

## 8. Studio Agent 参考要点

- 短 API：`read_platform_example` → `light-app-action-invoke`
- 勿把本模板全文塞进 system prompt

## 9. 已知缺口 / 下一优化点

- 随波次打磨 UI 与边界用例

## 10. 实现波次与 changelog

- **波次**：B
- **changelog**：内置调用示例，固定打 `pkg:demo-action-provide`
