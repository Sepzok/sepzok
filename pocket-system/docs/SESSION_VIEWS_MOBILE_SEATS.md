# Session Views：移动端（无三席底栏）

手机端不使用导航 / 对话 / 运行三席底栏。会话与运行用浮层 `SessionViewsModeSwitch` 切换；离开走系统返回，与文件夹上一级走同一条返回链。

## 进入

只有两条进入路径：

- 在「我的设备」里打开节点的空间菜单，自动进入会话视图上下文。
- 在空间菜单里点叶子：对话类叶子进入对话席，运行类叶子（webpage 等）进入运行席。

首页选项与管理页不提供会话视图入口。

## 交互

- **导航** = 首页（宫格 / 空间菜单）。长按菜单或预留空白带进入对应对话页。
- **对话** = 节点 scope 下的 `VoiceChatPage`（长按菜单 / 空白带，或模式开关切「对话」）。写入 `sv:menu:` + `spacePath` + `peerOrigin`；`workspace` remote 点叶直接进对话席。宿主侧仅当 `library` + `chats` 且已有 `libraryDetailAppId`（VoiceChat 详情）才映射为对话席；纯对话名单（`openChatsList`）作为普通列表，不显示运行 | 对话开关。节点对话始终由节点 scope 承接，不打开宿主对话名单。一个菜单或分组固定一条对话，记在 session-data 该菜单下的 chat 条目里。手机和桌面打开同一条。超过间隔再发送时另起一段，分割线标在间隔处；节点按页返回记录，本机不另存正文。桌面官方输入框由会话宿主按长度压缩。
- **运行** = 点叶 / 开应用（webpage 等）。对话与运行之间用 [`SessionViewsModeSwitch`](../src/components/SessionViewsModeSwitch.tsx) 切换；切对话时复用同一 `svChatScope`。
- **离开**：导航根上的系统返回（`__sepzokHandleBack` → `leaveSessionViewsMobileHost`）。先剥文件夹栈；回到根后卸掉会话视图上下文，清空 peer 运行面与节点对话 scope。信息栏不放「离开」按钮，底栏也不放第二个出口。
- 进入节点后，底部启动栏与普通首页一致，不额外隐藏。
- 三席坞 `SessionViewsSeatDock` 不挂载；`shouldShowSessionViewsSeatDock` 恒为 false。

## 验收

- guided-docs / 安装包：页面中没有 `session-views-seat-dock`，也没有 `home-info-leave-sv`。
- 首页选项与管理页不出现会话视图入口。
- 进入节点后底部启动栏与普通首页一致。
- 长按菜单写入 scope 键 `sv:menu:` 与 `spacePath`。
- 系统返回从节点回到首页，清空运行面与节点对话 scope。
- 判定失败的情况：三席坞以 `display:none` 存在仍算失败；菜单长按落到无 scope 的全局 chats 列表算失败；信息栏或底栏出现离开按钮算失败。
