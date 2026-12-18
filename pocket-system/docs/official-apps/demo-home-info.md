# 首页信息栏演示（`demo-home-info`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `demo-home-info` |
| name | 首页信息栏演示 |
| kind | `app` |
| tier | `simple` |
| source | `builtin` |
| domain | `platform` |
| status | `ready` |
| version | `1.1.0` |
| packageSlug | `demo-home-info` |
| packageKey | `—` |
| platformExampleIds | `home-info` |
| heavy | `false` |

## 2. 用户价值

用 `sepzok.home.info.say` 把短提示发到顶部信息栏。

## 3. 范围与非目标

- **范围内**：作为官方模板复制使用；教学首页信息栏通道。
- **非目标**：官方架上直接当个人应用长期写入；硬编码第三方 API Key。

## 4. 依赖宿主 API / 权限 / 网关

- platform-examples: `home-info`
- 源码须出现 `sepzok.home.info`（或 `sepzok.home`）以便注入桥

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

本地日志键前缀 `sepzok-demo-home-info-`。复制件互相隔离。
