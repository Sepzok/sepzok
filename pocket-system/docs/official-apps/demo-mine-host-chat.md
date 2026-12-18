# 问我的设备（`demo-mine-host-chat`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `demo-mine-host-chat` |
| name | 问我的设备 |
| kind | `app` |
| tier | `simple` |
| source | `builtin` |
| domain | `platform` |
| status | `ready` |
| version | `1.1.0` |
| packageSlug | `demo-mine-host-chat` |
| platformExampleIds | `mine-host-mesh` |
| heavy | `false` |

## 2. 用户价值

本机短答；本机不够时用你的其它随造作答，多台时点选设备名。

## 3. 范围与非目标

- **范围内**：演示「我的」设备网格上的本机短答与跨设备作答。
- **非目标**：硬编码第三方 Key；调用 `sepzok.ai`。

## 4. 依赖宿主 API

- platform-examples: `mine-host-mesh`
- `sepzok.reply.chat`（可经 mesh 落到其它我的设备）

## 5. 文件结构

`index.html` / `styles.css` / `main.js`
