# Studio 轻应用：高回归运行时坑（按需读）

## 适用范围

**适用（Studio 写轻应用 / 立体游戏的 Agent）**

- 沙箱 iframe 内的 HTML/CSS/经典 JS
- `set_meta` / `check_preview` / `read_platform_example` 交付链
- 横屏游戏、全屏开局/结算遮罩、安全区与键盘布局、系统键盘面、密集创作工作台

**不适用（勿在轻应用里「修」这些）**

- 随造宿主 SPA：`src/index.css`、`#root`、CSS force-landscape/portrait、安装版应用
- Cursor 本机工程规则（commit / 宿主仓库 Agent 规则 / Agent Beat UI 等）——那是宿主仓库 Agent，不是轻应用 Agent
- 把整份 preset / README 当 API 文档（只用 platform example + 本流程包）

典型回归（2026-08）：短横屏上开始按钮「看起来居中却裁切」。根因常在**应用遮罩 CSS**（flex+overflow / 非对称 safe-area）；偶发宿主 `#root { min-height: var(--vvh) }` 与强制横屏冲突——后者只宿主可修，轻应用侧仍按第 1 节写遮罩。

## 1. 全屏遮罩居中（短舞台必读）

症状：开始/结算面板「离顶部一截」却沉到屏幕外，按钮被裁。

轻应用内：

1. 先 `read_platform_example` → `overlay-modal-center`（可再读 `mobile-safe-layout`）。
2. **禁止**同一节点同时 `display:flex; align-items:center` + `overflow:auto`。
3. 遮罩用 `position:fixed; inset:0; overflow:hidden`；内层 `flex:1; min-height:0` 再居中。
4. 面板 `max-height:100%`，正文滚动，主按钮放在不滚动的 `.panel-actions`。
5. 上下 padding 取 `max(safe-t, safe-b)`（对称），勿只上大下小。

横屏游戏另读 `preferred-orientation`：按**逻辑横屏短边**布局（常见高度只有 ~360–400px）。

## 2. 横屏 meta（轻应用内）

- 必须 `set_meta({ preferredOrientation: 'landscape' })`。
- 禁止引导用户开系统旋转；禁止 iframe 内 `screen.orientation.lock`。
- Studio 预览界面保持竖屏属宿主行为；全屏 standalone 才强制横屏。
- 勿在应用里「修复」宿主 `#root` / `--vvh` 冲突。

## 3. 移动端安全区与键盘

有固定顶底栏或输入框：`read_platform_example` → `mobile-safe-layout`。  
`viewport-fit=cover`；顶栏 `safe-area-inset-top`；底栏叠加 `--keyboard-inset`；全屏高度优先 `--vvh`，勿死用 `100vh`。

## 3.1 中文被挤成竖排（小锚点）

症状：气泡 / toast / 芯片上的中文一字一行，像竖排。

根因：`overflow-wrap: anywhere` 或 `word-break: break-all` 会把 **min-content 收成约 1 个字**。父级若是「跟着内容收缩」的绝对定位锚点、`width:100%` 的浮层、或窄 flex 列，盒子会先缩到一个字宽，再被迫换行。

轻应用内：

1. 正文用 `overflow-wrap: break-word` + `word-break: normal`（宿主基线已按此覆盖 `anywhere` / `break-all`）。
2. 浮层 / 气泡宽度用 `min(16rem, calc(100vw - 32px))` 或 `position:fixed` 相对视口，**禁止** `width:100%` 挂在图标那么大的锚点上。
3. 绝对定位气泡放到全屏 overlay 里再 `left/top` 对齐品牌角色，不要当锚点的块级子元素去吃父级宽度。

## 3.2 系统键盘面（claim 输入法必读）

症状：自制输入法比系统键盘槽高，下面一截被裁或要在键盘里滚动。

根因：键盘 WebView 是固定高度条（默认 280px，上限 640），不是整页。Studio 常把 `mobile-safe-layout` / `100vh` / `100dvh` / `min-height: var(--vvh)` 抄到键盘面上。

轻应用内：

1. 按键键盘先 `read_agent_workflow` → `ime-keyboard-skeleton`，再 `read_platform_example` → `ime-pad-fit` / `ime-pad-chrome`（可再读 `speech-ime` / `ime-pad-keys`）。
2. `html,body,#pad { height:100%; overflow:hidden }`；**禁止** `100vh` / `100dvh`。
3. `setHeight` 对齐画出的条（常见 220–320）。宿主会夹到 640，更高仍裁切。
4. `status().surface === 'keyboard'` 时藏掉设置页 / 整页 chrome，多出来的 UI 放在条里面。
5. 空格 / 回车 / 删除 / 切换与字母行同一行高（`ime-pad-chrome`）。听写才抄官方「随造听写」的大按钮。

## 3.3 密集创作工作台（与安全区不是同一件事）

症状：音序器 / 剪辑 / 绘图 / 建模把全部功能排成纵向卡片，主工作区被挤没或被 `overflow:hidden` 裁掉。

`mobile-safe-layout` 只管安全区与软键盘。信息架构另读：

1. 先 `read_platform_example` → `mobile-dense-workbench`（固定顶栏 + 主工作区 + 固定模式栏；低频操作进覆盖式工具面板）。
2. 多场景、多对象、操作还在涨 → 再读 `mobile-dense-workbench-scale`（固定模式最多五项；场景 + 选中对象 + 模式解析工具；低频命令进更多操作）。
3. **禁止**纵向卡片流；**禁止**只给 `body` 加 `overflow:hidden` 后裁掉功能。
4. 表单 / 文章 / 设置不要抄工作台骨架。

## 4. WebGL 全黑 / 空画布（立体游戏必读）

症状：预览/试玩只有黑屏或空白 canvas，控制台偶发无错。

轻应用内：

1. Three 放工作区 `lib/three.min.js`，HTML 按序 `<script src>`；宿主按序内联核心/小文件。大包（`textures-hi` / `vfx` / `portrait` / `cc0-pbr*` 等）由宿主改挂 CloudBase `<script src>`，勿 Poly Haven CDN。
2. `renderer.setSize(w, h, true)`——**禁止**第三参 `false` 再靠 CSS 把 canvas 拉满（缓冲可为 0 → 全黑）。
3. 尺寸：`w/h = Math.max(window.inner*, root.client*, 2)`；同时挂 `window.resize` 与 `ResizeObserver(root)`（Studio 面板改尺寸常不触发 window resize）。
4. 无 `THREE` / WebGL 失败须显式 `#error` 或文案，勿静默空场景。
5. 骨架可先 `read_platform_example` → `webgl-scene-lite`（含正确 resize）。

## 5. 从开发约定提炼的 Studio 纪律（软）

下列条目来自宿主工程约定与历史高回归，**仅约束轻应用 Agent 行为**：

| 主题 | 要求 |
|---|---|
| 平台 API | 索引已有 id 直接 `read_platform_example`；禁止臆造 `sepzok.*` |
| 首页桥 | 普通轻应用禁止 `createSepzokHostClient`（首页/皮肤专用） |
| 脚本模型 | 经典脚本内联；勿 ESM `import`/`export` / import map；多文件靠全局符号；**禁止**全局 `function $` 助手，用 `byId` 且只定义一次（见第 5.1 节） |
| 预览门禁 | 改应用：`check_preview` 通过后再 `finish`；纯问答不必 check |
| 堆栈行号 | `about:srcdoc:行号` **不是**工作区源文件行号 → `grep_file` 按函数名定位 |
| 内联 JS | 宿主内联核心/小 `.js`；大包走云端 `<script src>`。二分须改/删对应文件，不能只删 HTML `<script src>` |
| 存储 | `local-storage-prefix` + try/catch；仅限少量状态。多条记录用 sepzok-store。图片、视频和其它文件用 `files-save`（`sepzok.files.save`）。data URL 文件写入会被拒绝 |
| 能力密钥 | `pocket.capability` / `pocket.ai` 禁硬编码业务 Key；缺失则 UI 明示，勿静默假成功 |
| 图标 | `list_icons` / `search_icons` / `set_icon`；禁止 emoji 当应用图标 |
| 跨应用 | 禁止实现「读其它应用源码」或「调用上级 Sepzok/Studio」的 API |
| Harness | `search_harness_rules` / `read_harness_rule` 按需；勿假设已注入 system；冲突以平台硬约束为准 |
| 立体游戏 Three | 本轮需要立体时先读 `heavy-webgl-skeleton` 与对应 `webgl-*` 示例；黑屏见第 4 节 |
| 调试残留 | 修完布局/预览后勿留下临时 `console` 探针、占位 debug 按钮或无用探测脚本 |

### 5.1 `Identifier '$' has already been declared`

症状：预览/运行控制台报 `Identifier '$' has already been declared`（或同类重复声明）。

原因：宿主把工作区全部经典 `.js`（及 HTML 内联 `<script>`）打进同一 `about:srcdoc`，**全局符号共享**。每个文件各写一次 `function $(id) { … }` 即在合并文档里重复声明。

做法：

1. DOM 助手命名为 `byId`（或其它非 `$` 名），**全应用只定义一次**。
2. 勿在 `index.html` 内联脚本与 `main.js`（或其它 `.js`）各写一份同名全局函数。
3. 写入门禁会拒绝 `function $(`；单文件语法通过也不等于跨文件不冲突——合并作用域才是真相。

## 6. 涉及布局时的推荐读取顺序

1. 遮罩/开局结算 → `overlay-modal-center`
2. 表单/底栏 → `mobile-safe-layout`
3. 密集创作页 → `mobile-dense-workbench`（多场景/多对象再读 `mobile-dense-workbench-scale`）
4. 横屏游戏 → `preferred-orientation`（+ 安全区与遮罩）
5. 系统键盘面 → `ime-keyboard-skeleton` → `ime-pad-fit` / `ime-pad-chrome`（+ `speech-ime` / `ime-pad-keys`）
6. WebGL / 黑屏 → 第 4 节 + `heavy-webgl-skeleton` → 具体 `webgl-*-loop` / kits
