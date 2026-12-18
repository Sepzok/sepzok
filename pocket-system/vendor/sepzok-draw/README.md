# sepzok-draw

面向人和 AI 的 2D 画素材工作台。文档是唯一真相，视口只是预览。导出 PNG / `.p2d.json`，给轻应用、Play、2D 角色工坊用。

这不是 Photoshop，也不是 Sepzok 轻应用。

## 两种跑法

同一套 `DrawShell`，用 `DrawHost.kind` 区分。

| 交付面 | 入口 |
| --- | --- |
| 独立 | 本目录 `npm run dev`，`kind: 'standalone'` |
| 嵌入 Sepzok | pocket-system `DrawView`，`kind: 'pocket'` |

独立应用必须能不装 Sepzok 闭环。本机工作副本是 pocket-system 的 `vendor/sepzok-draw`。远程仓建好后再挂 submodule。`../sepzok-draw` 若存在必须是指向本目录的符号链接。

## 用法

- 底栏选笔、填色、方、圆
- 笔：硬圆、软边、铅笔、墨线、马克笔、喷枪、炭笔、像素、油画；可调粗细、硬度、浓度、流量、间距
- 对话可按图层铺大色和暗部（油画笔触）；图标口令仍是圆、方、地砖
- 快捷口令：「圆形红图标」「16 格草砖」「加一层」
- 嵌进 Sepzok 时「问 AI」走宿主系统 AI

## 不做

调整图层混合、智能对象、CMYK、完整 PSD、导入 Photoshop 笔刷文件。
