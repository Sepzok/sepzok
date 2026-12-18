# 步数演示（`demo-activity-steps`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `demo-activity-steps` |
| name | 步数演示 |
| kind | `app` |
| tier | `simple` |
| source | `builtin` |
| domain | `platform` |
| status | `ready` |
| version | `1.1.0` |
| packageSlug | `demo-activity-steps` |
| packageKey | `—` |
| platformExampleIds | `activity-steps` |
| heavy | `false` |

## 2. 用户价值

点一次，看到本机今天走了多少步。

## 3. 范围与非目标

- **范围内**：`pocket.activity.getSteps` 的 `today` / `session` / `boot`；权限申请；安装版计步传感器。
- **非目标**：距离、卡路里、历史曲线、Health Connect / 健康 App 同步。

## 4. 依赖宿主 API / 权限 / 网关

- `pocket.activity.getCapabilities` / `getSteps` / `requestPermission`
- 能力：`pocket-activity` / 宿主插件「运动数据」
- 安装版：Android `ACTIVITY_RECOGNITION`；iOS 运动与体能训练

## 5. 文件结构

`index.html` / `styles.css` / `main.js`

## 6. 复制后行为与 storage 约定

- 复制 → 新 `PocketApp.id`，前缀 `pocket-demo-activity-steps-`
- 只记上次读到的步数摘要，不编造数字
- 官方预览 ephemeral

## 7. 验收清单

- [ ] 安装版点「读取今日步数」出现本机数字
- [ ] 网页不显示假步数，提示「网页上看不到步数，用安装版应用才能记」
- [ ] `completeDay` 为假时写「从打开起算」
- [ ] 移动端安全区 / 触控目标可用

## 8. Studio Agent 参考要点

- 短 API：`read_platform_example` → `activity-steps`
- 不要编步数；`preview` / `unsupported` / `permission` / `warming` 原样处理

## 9. 已知缺口 / 下一优化点

- 网页上看不到步数，用安装版应用才能记
- 今日从首次采样起算，午夜附近没开着随造会偏少

## 10. 实现波次与 changelog

- **波次**：B
- **changelog**：`pocket.activity` 上线后的内置演示
