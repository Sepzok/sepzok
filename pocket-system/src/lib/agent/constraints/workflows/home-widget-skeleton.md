# 首页卡片：先写文件再声明

1. 确认用户要做**首页仪表盘卡片**（钉在首页格子里），不是应用列表一行摘要（那是 `list-preview`），也不是应用列表快捷操作（那是 `home-quick-actions`）。
2. 立刻 `read_platform_example` id=`home-widget`（不必先 list）。
3. **先** `write_file widget.html`，用示例里的 `widgetHtml()` 当骨架：`html,body` 用 `height:100%`；必须 `overflow-x:hidden`；禁止 `100vh` / `100dvh` / `mobile-safe-layout`。
4. 入口文件已经在工作区之后，再 `set_meta({ homeWidget: { entry: 'widget.html', size: 's' } })`。`size` 也可用 `m`（整宽矮卡）或 `l`（整宽高卡）。**禁止**先声明再写文件。
5. 点空白由宿主打开完整应用；卡片里的按钮自己 `stopPropagation`。
6. `check_preview` 通过后再收反馈。清除：`set_meta({ homeWidget: null })`。
