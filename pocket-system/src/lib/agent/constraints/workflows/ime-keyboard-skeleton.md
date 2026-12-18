# 按键输入法：先声明再画条

1. 确认用户要做**可选用的系统键盘**（出现在设置 → 键盘），不是应用里一个「占用键盘」按钮，也不是听写。
2. **听写**（按住说话出字）才抄官方「随造听写」：`speech-ime` + `speech-asr`。**按键键盘不要抄随造听写的大号按住说话 / `.btn` / `.btn-ghost`。**
3. 立刻 `set_meta({ acceptKeyboard: true })`，再写文件。手势 `claim()` 仍可占用，但可选用的键盘必须声明。
4. 本清单已点名的 id 直接 `read_platform_example`（不必先 list）：
   - 桥与声明：`speech-ime`
   - 半高槽：`ime-pad-fit`（`height:100%`；禁止 `100vh` / `100dvh` / `mobile-safe-layout`）
   - 键帽与底栏：`ime-pad-chrome`（空格 / 回车 / 删除 / 切换与字母行同一行高，不是网页按钮）
   - 多指：`ime-pad-keys`
   - 中文组字：`ime-pinyin`（勿自带词库）
5. 骨架就是键盘条：`html,body,#pad { height:100%; overflow:hidden }` + 字母行 + 底栏功能键；`setHeight` 对齐画出的条（常见 220–320）。`status().surface === 'keyboard'` 时藏掉设置页。
6. `check_preview` 通过后再收反馈。
