# 会话数据演示（`demo-session-data`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `demo-session-data` |
| name | 会话数据演示 |
| kind | `app` |
| tier | `simple` |
| source | `builtin` |
| domain | `platform` |
| status | `ready` |
| version | `1.1.0` |
| packageSlug | `demo-session-data` |
| packageKey | `—` |
| platformExampleIds | `session-data` |
| heavy | `false` |

## 2. 用户价值

打开本机或已允许分享的我的设备上的空间，列出笔记，或写入一条。

## 3. 范围与非目标

- **范围内**：`sepzok.session.open` / `search` / `create` / `close`；点选设备与空间；查看与修改授权。
- **非目标**：轻应用里填地址、端口、空间 id 或用户头；另开第二路直连会话数据服务。

## 4. 依赖宿主 API / 权限 / 网关

- `sepzok.session`（能力 `sepzok-session` / `session_data`；写入另加 `session_data_write`）
- 数据提供端在「我的设备」打开会话数据分享；本机需会话数据服务在听

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 复制 → 新应用 id，前缀 `sepzap-demo-session-data-`
- 本地只记草稿标题；笔记正文在会话空间里
- 官方预览 ephemeral

## 7. 验收清单

- [ ] 本机会话数据已分享：打开 → 选空间 → 列出笔记
- [ ] 有修改授权：写入笔记后列表更新
- [ ] 拒绝或未分享：失败可见，不假装成功
- [ ] 勿在轻应用里写 `spaceId` / `127.0.0.1:4531` / 用户头
- [ ] 移动端安全区 / 触控目标可用

## 8. Studio Agent 参考要点

- 短 API：`read_platform_example` → `session-data`
- 勿把本模板全文塞进 system prompt
