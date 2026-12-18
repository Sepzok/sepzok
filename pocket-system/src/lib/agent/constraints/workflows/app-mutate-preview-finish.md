# 改应用：一轮做完 → 预览 → finish

1. 判定本轮是改应用（非纯问答）。
2. 用户看得见的任务计划写在 `plans/<n>.md`，也可用 `update_create_plan`（`update_task_brief` 会并进同一份）。空应用默认当计划：能写出至少两条针对用户这句话的能勾步骤（YAML 可带短名 / icon）就写下来。明显只是讨论、没有可计划的内容，不要硬写计划，也不要每轮问要不要开始。计划可勾后停下，由宿主按偏好自动开始做；不要 `ask_user` 问要不要开始。用户发出要做的需求后由宿主进入执行；尚未进入执行时不要写应用文件。不要写「做出可玩的第一版」或把原句按顿号切开。做成一条就勾完成，做不到勾跳过并写 `skipReason`。不要每个应用都列键盘、首页卡片、快捷、扫码、分享；换算/清单类不要提议快捷或卡片。改应用第一批可读文件，并可用一条 `ask_user(purpose=plan)` 问可并行偏好（可带 options；assumption 可省略）；本轮不暂停。硬分叉（要不要改文件）仍用带 options 的 `ask_user` 暂停。用户消息已带【制作偏好】则不要再问同一批。用户消息带了「蓝图：…」或「计划：…」时对准那一点改。
3. **发出需求后写应用文件**：`index.html` + `styles.css` + `main.js`（不要把样式和逻辑全塞进一份 HTML）+ 存储/列表或玩法。名称和图标只走 `update_create_plan`，不要 `set_meta` 定名，不要 `set_icon`。每个应用都要有目录图标，并设好图标颜色和背景色，不要跳过。**改已有应用时不要改目录图标**；只有用户明确要换图标才传 `icon`。用户已发出需求（宿主开工提示写明用户已经发出需求）时立刻写文件；还没有可用计划则同一轮先写计划再写应用，禁止再 `ask_user` 确认计划或问要不要开始。不要把用户口头出现「按这份计划开始做」当成已确认。不要只做版面就停下来问。接功能前自己判断对话/听写/朗读是否明显更省事：有价值先 `read_agent_workflow` id=`host-capability-fit`，用 `ask_user` 列表请用户确认后再接线；换算/计分/纯清单不要提议。已有可跑应用时，若本轮会换成另一种东西（新存储主路径、换主流程、拆掉正在用的能力），先 `ask_user` 带选项，问题是一句用户能看见的结果 + 继续 / 改口，`then: ["studio.app.modify","studio.ask.dismiss"]`。文案、颜色、按钮大小、版面微调直接做，不要问。`purpose=plan` 仍不暂停。
4. `write_file` / `edit_file` 会做语法校验，并拦住 HTML 丢掉 JS/测试仍在引用的 id；失败则按消息修复，勿强行 finish。要删控件先改 JS/测试再改 HTML。
5. 小步补逻辑；禁止未定义全局类（如 `Game`）直接 `new`。
6. 空白起始页做出第一版：`check_preview` 即可 finish，不必先写测试。已是可用应用再改主路径：先 `read_platform_example` id=`light-app-tests`，维护 `tests/ui.js`（须含 `click` / `fill` / `expectText`，不能只 `expectVisible`）。纯问答不改文件则不必。
7. 准备收尾前调用一次 `check_preview`；失败则修后再查。禁止每次小改都 check；同一错误勿空转。需要看清控件再动手时才 `interact_preview`（先 snapshot）；不替代 `check_preview` / `run_tests`，不要当逐步调试器刷。预览由宿主勾，不要空口标完成。
8. 已是可用应用再改主路径：维护 `tests/ui.js` 后调用 `run_tests`（同时有 ui+unit 时用 suite=all）通过再 finish。第一版可无测试。`interact_preview` 只在测试失败且看不懂页面时排查；修好后仍须 `run_tests` 通过，不要只靠 interact 就 finish。
9. 写过文件后：做成一条就勾完成，做不到勾跳过并写 `skipReason`。预览由 `check_preview` 勾。空白起始页 / 空白世界仍不能 finish。功能项仍为 `todo`/`doing` 时不能 finish；全部完成或合法跳过可以 finish。每一版 `plans/<n>.md` 就是该版的完整清单；finish 只封存当前版，不再另写 `plan.md`。讨论未写文件可直接 finish。空应用第一轮不要默认 `ask_user`。硬分叉才带 options 提问。不要传结束类 options（「就这样」由宿主提供）。
10. 用户点「就这样」由宿主结束本轮，不必再 `finish`。用户要继续改时，下一版从上一版完整清单复制起步，用 `update_create_plan` 重写本轮完整清单（保留、修改、去掉），不要只写增量，也不要把用户原句按顿号切成条目。预览未过时循环 nudge。功能项还开着时不要把工具收成只剩 finish。
11. 纯问答：不改文件，直接答后 `finish`，不必勾清单。
