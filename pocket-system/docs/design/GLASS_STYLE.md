# 随造产品界面美术方案：清透玻璃（A）

这是产品界面的总美术指导。宿主各页、浮层和控件按这里做，网页版与安装版同一套。轻应用正文和 `src/lib/presets` 里的预置示例保持作品自己的外观。官网展示页按展示页排，不套这套工具控件。DSH 桌面、画素材 / 投屏插件、体素等旁路产品面也不套这套宿主 chrome。

方案里并存两种用法，不是两套互斥主题：

1. **通用玻璃**：产品壳（首页、创作、对话、商店、设置、底栏、浮层、表单基类）读 `--glass-*`。半透明底板；毛玻璃只写在 `data-backdrop-paint="ok"` 的规则里，探测未通过时只留半透明底板。
2. **协议类决定面**：协议闸、登录前同意（以及同类长文阅读 / 关键选择闸、宿主阻塞确认如登录后即可使用）用实色 `--glass-decision-bg` 与 `--glass-decision-edge`。字、按钮、圆角仍走同一套玻璃令牌，但不透、不放薄、不写 `backdrop-filter`。阻塞确认闸挂 `.modal.decision-surface`（或宿主位 `.remember-ask-card--host`），不要只靠半透明 `--glass-card-bg`。统一风格指指令牌一致，不是每张卡都糊一层毛玻璃。

自动检查：`npm run check:glass-style`（挂在 `lint` 上）。计数只降不升：没写在 `data-backdrop-paint="ok"` 规则里的 `backdrop-filter`；写了背景、圆角或文字色却不读 `--glass-*` 的样式文件；这些属性用字面值而不是 `var()`；组件 `style={{}}` 里的十六进制色值；主色渐变 `--glass-primary-bg` 被同规则后续 `background-image: none` 清掉（或塞进 `background-color`）导致白字落在浅色底上（`primaryFillWiped` 保持 0）；`position: fixed` 的浮层背景不得用半透明 `--glass-card-bg`，浮在内容上要读文字的面读 `--glass-decision-bg` 或 sheet 面（`cardGlassOverlay` 保持 0）。胶囊圆角和不透明白底由 `check:ui-chrome` 同样只降不升。规则 `.cursor/rules/pocket-glass-style.mdc` 每轮进入上下文。决定面合同另由 `src/styles/glassTokens.test.ts` 锁：决策底板不进模糊探测放薄块，协议闸与登录同意样式不写 `backdrop-filter`；主按钮渐变填充不被清掉。

## 为什么是 A

首页本来就是壁纸加半透明，浮层与首页同一语汇，换页不跳。主色柔和蓝，不抢内容。毛玻璃已有探测与回退机制（`host-webview-compat.mdc`）。协议与登录同意是决定面：行业里用暗罩加实色卡，需要稳定对比，不适合毛玻璃。

## 设计令牌

数值来自已定稿预览。落地时写成 CSS 变量，页面只读变量，不再散写色值。

| 类别 | 令牌含义 | 取值 |
| --- | --- | --- |
| 文字 | 主文字 / 次要 / 弱 | `#18222f` / `#4b586b` / `#5a6679` |
| 强调 | 主色 / 渐变 | `#3d6df0` / `#5b8cff → #3f6cf0` |
| 强调文字 | 选中字色 | `#2753d6` |
| 强调底 | 选中底 / 边 | `rgba(61,109,240,.16)` / `rgba(61,109,240,.5)` |
| 浮层 | 面板 | `rgba(246,249,255,.6)`，`blur(30px) saturate(1.5)`，顶边 `1px rgba(255,255,255,.85)`，阴影 `0 -10px 40px rgba(80,100,150,.18)` |
| 控件底 | 分段 / 步骤轨 / 输入 | `rgba(255,255,255,.5)`，边 `rgba(255,255,255,.7)` |
| 选中块 | 分段选中 | `rgba(255,255,255,.88)`，阴影 `0 2px 8px rgba(70,90,140,.15)` |
| 卡片 | 创意卡 / 内容卡 | `rgba(255,255,255,.62)`，边 `rgba(255,255,255,.85)`，阴影 `0 8px 30px rgba(70,90,140,.16)` |
| 主按钮 | 执行类 | 渐变同强调，阴影 `0 6px 16px rgba(63,108,240,.4)`，高 46，最小宽 108 |
| 圆角 | 面板 / 卡片 / 分段内块 / 胶囊 | 28 / 26 / 12 / 999 |
| 字号 | 标题 / 正文 / 辅助 | 19 / 15 / 12 |
| 壁纸 | 首页底 | 蓝 `#b8d6ec`、淡紫 `#c9b6e6`、浅杏 `#f7d6b5` 的柔和渐变 |

没有不透明纯白面板：半透明表面一律用 `rgba` 白，而不是 `#fff`（`translucent-no-opaque-white.mdc`）。

## 控件角色

相邻控件按职责分档，同一族里权重不同（`adjacent-control-style-roles.mdc`）。

- **模式分段**（对话 / 制作）：胶囊轨加白色选中块。
- **步骤条**（创意 / 计划 / 预览 / 历史）：带序号的胶囊轨，当前步骤着强调底，数字圈填主色；暂不可用的步骤淡显。
- **次级分段**（应用 / 游戏）：圆角矩形轨，比模式分段小一档。
- **面包屑**：左侧圆形返回，路径用斜线分隔，当前层是白底胶囊。
- **可选内容标签**：半透明胶囊，选中填强调底并描边。
- **卡片操作**：图标加文字的轻操作，宽度统一 52；主操作靠右，渐变胶囊。
- **输入条**：半透明胶囊，始终是真实输入框，右侧是添加按钮。

同一行同职责控件保持同高同最小宽（`button-size-stable.mdc`）。

## 创作页结构合同

- 头部一行：返回、对话 / 制作、运行。「运行」是动作，不进步骤条。
- 步骤条在头部下方。
- 创意内容区从上到下：应用 / 游戏、面包屑、分类标签、创意卡、输入条。
- 创意卡固定在输入条上方，占自己的行，不盖住分类；卡内操作用图标加文字，「更多」收其余项。
- 底部输入条在所有状态下都是输入框，键盘弹出时不挤掉卡片。

## 其余页面的落点

- 对话：空态要有引导，不是单个按钮；气泡、快捷回复、输入条都用上面的令牌。
- 首页：应用格、示例卡、分类条、底栏统一用半透明控件；「新」标记收成更轻的形式；提示文字不小于 13。
- 设置等不带壁纸的列表页：沿用文字、强调、圆角令牌，面板底用浅色半透明或实色，不为凑玻璃而硬加模糊。
- 协议与登录前同意是决定面：底板用实色 `--glass-decision-bg`，边用 `--glass-decision-edge`，字与按钮用同一套文字 / 强调 / 圆角令牌。对比要稳定，不透出背后内容，不写 `backdrop-filter`。行业里这类闸是暗罩加实色卡，不是毛玻璃。宿主阻塞确认（登录、授权、更新、删除设备等）走 `.modal.decision-surface`，不要继承半透明 `.modal` 卡底。

## 实现约束

- 安装版 WebView 最低 Chromium 97：毛玻璃只在 `data-backdrop-paint="ok"` 时启用，否则只留 `rgba` 底板（`host-webview-compat.mdc`）。不用 `:has()` 决定布局。
- 顶部固定条读 `--safe-top`（`fixed-chrome-safe-area.mdc`）。
- 中文文案沿用现有用词，不借改版改词（`pocket-zh-natural-copy.mdc`）。
- 皮肤体系不变：外观 token 走 `[data-skin]` 与 host token（`pocket-skin-pack.mdc`）。清透玻璃是宿主默认外观的新基线，其它内置外观按各自 token 取值，不强行套这套色。
- 深色外观沿用同一套令牌结构，取值参考备选 C。

## 备选方案

| 方案 | 适合 | 状态 |
| --- | --- | --- |
| B 中性工具台 | 高密度管理页、桌面端 | 备选 |
| C 深色工作台 | 深色外观的取值参考 | 备选 |
| D 活力卡片 | 儿童或轻游戏向外观 | 备选 |

## 令牌与原子样式清单

令牌在 `src/styles/glass-tokens.css`，原子样式在 `src/styles/glass-primitives.css`，都由 `src/index.css` 引入。守卫：`src/styles/glassTokens.test.ts`。页面样式只读 `--glass-*`，不再散写色值；缺令牌先补令牌文件。

### 取值分层

- 默认外观（`:root`）是 flat 取值：底板略不透明，没有模糊也可读。`html[data-backdrop-paint='ok']` 下底板放薄到上表取值。决定面（`--glass-decision-bg`）在探测通过时也不放薄。
- 其它内置浅色外观（cobalt / editorial / terminal / plain）只换「身份」变量（文字、主色、底板色），其余沿用。
- 深色外观（默认外观的深色、cobalt-dark / plain-dark / terminal-dark / bloom）同一套变量名，取值参考备选 C。
- 用户皮肤在支持 `color-mix` 的 WebView 里按自己的 `--color-*` 推导，更老的 WebView 保持默认浅色玻璃。
- `backdrop-filter` 只写在 `html[data-backdrop-paint='ok']` 之下的规则里；令牌文件只给 `--glass-*-filter` 的值。

### 令牌

| 变量 | 用途 |
| --- | --- |
| `--glass-ink` / `--glass-ink-muted` / `--glass-ink-faint` | 主文字 / 次要 / 弱 |
| `--glass-ink-label` / `--glass-ink-body` / `--glass-ink-placeholder` | 标签与面包屑字 / 卡片正文 / 输入占位 |
| `--glass-accent` / `--glass-accent-gradient` | 主色 / 渐变（主按钮） |
| `--glass-accent-ink` / `--glass-accent-soft` / `--glass-accent-edge` | 选中字色 / 选中底 / 选中边 |
| `--glass-on-accent` / `--glass-tag-bg` / `--glass-tag-ink` / `--glass-focus-ring` | 主色底上的字 / 卡片标签底与字 / 键盘焦点环 |
| `--glass-sheet-bg` / `--glass-sheet-edge` / `--glass-sheet-shadow` / `--glass-sheet-filter` | 浮层底板 / 顶边 / 阴影 / 模糊值（仅 ok 下使用） |
| `--glass-grab-bg` / `--glass-divider` | 拖拽条 / 浮层内分隔线 |
| `--glass-control-bg` / `--glass-control-border` | 模式分段、输入等控件底与边 |
| `--glass-steps-bg` / `--glass-ghost-bg` | 步骤轨底 / 幽灵按钮底 |
| `--glass-select-bg` / `--glass-select-shadow` | 模式分段选中块 |
| `--glass-select-sm-bg` / `--glass-select-sm-shadow` | 次级分段选中块 |
| `--glass-chip-bg` / `--glass-chip-border` | 内容标签 |
| `--glass-crumb-back-bg` / `--glass-crumb-back-border` / `--glass-crumb-current-bg` | 面包屑圆形返回 / 当前层胶囊 |
| `--glass-step-num-bg` | 步骤序号圆（未选中） |
| `--glass-card-bg` / `--glass-card-border` / `--glass-card-shadow` | 卡片 |
| `--glass-decision-bg` / `--glass-decision-edge` | 协议闸、登录前同意的实色底板与边。跟皮肤底板色走，不放薄、不写模糊 |
| `--glass-primary-bg` / `--glass-primary-ink` / `--glass-primary-shadow` | 主按钮 |
| `--glass-primary-height` / `--glass-primary-min-width` | 主按钮高 46 / 最小宽 108 |
| `--glass-composer-bg` / `--glass-composer-border` | 输入条 |
| `--glass-tip-bg` / `--glass-tip-filter` | 提示小胶囊底 / 模糊值（仅 ok 下使用） |
| `--glass-radius-sheet` / `--glass-radius-card` / `--glass-radius-seg` / `--glass-radius-seg-inner` / `--glass-radius-pill` | 圆角 28 / 26 / 12 / 9 / 999 |
| `--glass-font-title` / `--glass-font-body` / `--glass-font-small` | 字号 19 / 15 / 12 |
| `--glass-font-label` / `--glass-font-card-body` / `--glass-font-primary` / `--glass-font-tip` | 面包屑与幽灵按钮 14 / 卡片正文 14 / 主按钮 16 / 提示 13 |
| `--glass-sheet-pad-x`、`--glass-grab-width` / `-height` | 浮层左右内边距、拖拽条尺寸 |
| `--glass-h-seg` / `-seg-sm` / `-steps` / `-crumb` / `-chip` / `-ghost` / `-composer` / `-tip` | 各控件固定高 |
| `--glass-seg-item-min` / `--glass-seg-sm-item-min` / `--glass-chip-min-width` / `--glass-ghost-min-width` / `--glass-action-width` / `--glass-action-icon` | 各控件最小宽与轻操作宽 52、图标 20 |
| `--glass-wallpaper` / `--glass-wallpaper-blue` / `-lilac` / `-apricot` | 首页默认壁纸渐变及三个色点 |
| `--glass-motion` | 控件状态过渡（150ms，`prefers-reduced-motion` 下关闭） |

身份通道（只给外观块改写，页面不要直接读）：`--glass-ink-rgb`、`--glass-ink-muted-rgb`、`--glass-ink-faint-rgb`、`--glass-accent-rgb`、`--glass-accent-hi`、`--glass-accent-lo`、`--glass-tint-rgb`、`--glass-lift-rgb`、`--glass-shadow-rgb`。

### 原子样式

| class | 用途 |
| --- | --- |
| `.glass-sheet` | 浮层面板：圆角 28、顶部 1px 边、阴影；ok 下加模糊。内含左右内边距 |
| `.glass-grab` | 拖拽条 |
| `.glass-seg` | 模式分段：胶囊轨，子项 `button` / `span`，选中用 `.is-on` 或 `aria-selected` / `aria-pressed` |
| `.glass-seg--sm` | 次级分段：圆角矩形，比模式分段小一档 |
| `.glass-steps` | 步骤条：子项 `button`，序号 `.glass-steps__num`，文字 `.glass-steps__label`；`.is-on` 选中，`.is-disabled` 或 `disabled` 淡显 |
| `.glass-crumb` | 面包屑：`__back` 圆形返回、`__item` 路径、`__sep` 斜线、`__current` 当前层胶囊 |
| `.glass-chip` | 可选内容标签，`.is-on` 选中 |
| `.glass-card` | 卡片；可选 `__title` / `__tags` / `__tag` / `__text` / `__actions` |
| `.glass-action` | 图标加文字的轻操作，宽 52、图标 20、文字 12；文字放 `__label` 可截断 |
| `.glass-primary` | 渐变胶囊主按钮，高 46、最小宽 108；过长文字放 `__label` 截断 |
| `.glass-ghost` | 幽灵胶囊按钮（运行等），高 34、最小宽 70 |
| `.glass-composer` | 输入条：`__input` 真实输入框，`__add` 右侧添加按钮槽 |
| `.glass-tip` | 提示小胶囊，字号 13 |

`.context-sheet-panel`（`ContextSheetShell`）已按同一组令牌着色：底板、顶边、阴影、圆角、拖拽条、底部分段；页面自己覆盖面板背景的地方（如创作 sheet、对话 sheet、库助手面板）需要各自改读 `--glass-sheet-bg`。
