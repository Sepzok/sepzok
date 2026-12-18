# Sepzok Agent 约束包

Studio Agent 在 Sepzok 特殊运行时（沙箱无同源、经典脚本内联、宿主桥等）下的约束，分层交付。

## 分层

| 层 | 内容 | 升级 |
|---|---|---|
| L0 Hard | syntaxGate、finish↔check_preview、storage bridge、无 allow-same-origin | **仅应用发版** |
| L1 Stable index | `AGENT_SYSTEM_PROMPT` 短索引 | 随 SPA 发版；**不得**被包替换 |
| L2 Pack body | workflows、examples 正文、软约束、createGuide tails | **在线升级**（本包） |
| L4 Harness | 本机偏好 | 本地；不进本包 |

## 包格式

`format: "zaoget-agent-constraints"` · `version: 1`

源文件：

- `src/lib/agent/platform-examples/*.js`
- `src/lib/agent/constraints/workflows/*.md`
- `src/lib/agent/constraints/registry.ts`（与构建脚本 CONSTRAINTS 对齐）

构建：

```bash
node scripts/build-agent-constraints.mjs
# 或随 packages:build
```

产物：

- `src/lib/agent/constraints/builtin-pack.generated.ts`（SPA builtin）
- `public/agent-constraints/agent-constraints.sepzok.json`
- 旁边线上服务仓的 `content/agent-constraints/{catalog.json, agent-constraints.sepzok.json}`

## 云 API

- `GET /v1/agent-constraints` → `{ pack: { id, packVersion, sha256, … } }`
- `GET /v1/agent-constraints/package` → 包 JSON；头 `X-Sepzok-Package-Sha256`

信任：HTTPS + sha256；`requireCloud('agent_constraints')` fail-closed。OSS 无云时仅用 builtin。

## Agent 工具

- `list_agent_workflows` / `read_agent_workflow`
- `read_platform_example` 优先读合并后的约束包正文

**禁止**把包内容 unshift 进 system 前缀（prompt cache）。

## 常用软规则（节选）

| id | 用途 | 适用范围 |
|---|---|---|
| `overlay-modal-center` | 开局/结算全屏遮罩短舞台居中 | 轻应用 CSS；**不含**宿主 `#root` |
| `mobile-safe-layout` | safe-area / 软键盘 / `--vvh` | 有固定顶底栏或输入框的轻应用 |
| `preferred-orientation` | `set_meta` 横屏 | 游戏类轻应用；Studio 预览界面仍可竖屏 |
| `studio-runtime-pitfalls` | 布局/预览/横屏高回归流程包 | Studio 写轻应用；**不含**宿主工程改动 |
| `harness-on-demand` | Harness 按需读 | 勿 unshift 进 system 前缀（prompt cache） |

## 新增一条软规则

1. 若需示例：加 `platform-examples/<id>.js`，同步 catalog + 构建脚本 EXAMPLE_META。
2. 若需流程：加 `constraints/workflows/<id>.md`。
3. 在 `registry.ts` 与 `build-agent-constraints.mjs` 的 CONSTRAINTS 登记。
4. 跑构建 + `npm run agent:test`。
5. 云发版 content 目录；客户端 `syncConstraintPackFromCloud`。

新增 **硬门禁** 必须改应用代码，并在 `requiredGateIds` / registry 声明。

写软规则时必须标明 **适用 / 不适用**（轻应用沙箱 vs 宿主 SPA），避免 Studio Agent 去改 `#root` 或把 Cursor 工程规则写进应用。
