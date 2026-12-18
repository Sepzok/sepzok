import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  OFFICIAL_APP_PACK_MARKER,
  OFFICIAL_APP_PACK_REL,
  SYSTEM_PROMPT_MARKER,
  SYSTEM_PROMPT_REL,
  buildDesktopOfficialAppPack,
} from './sepzok-data-studio-harness.mjs'
import {
  VERIFY_APP_MARKER,
  VERSION_APP_MARKER,
  buildVerifyAppLauncherSource,
  buildVersionAppLauncherSource,
  defaultRepoRootFromKitModule,
} from './sepzok-data-verify-launcher.mjs'

export const AGENT_KIT_MARKER = '<!-- pocket-desktop-agent-kit -->'
export const CREATE_APP_MARKER = 'pocket-desktop-agent-kit: create-app'
export const CONSTRAINT_PACK_REL = 'studio/agent-constraints.sepzok.json'
export { VERIFY_APP_MARKER, VERSION_APP_MARKER }

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))

export function shouldWriteHostFile(abs, marker) {
  if (!existsSync(abs)) return true
  return readFileSync(abs, 'utf8').includes(marker)
}

export function findConstraintPackSource(opts = {}) {
  const extra = String(opts.constraintPackPath || '').trim()
  const candidates = extra
    ? [extra]
    : [
        join(opts.cwd ?? process.cwd(), 'public/agent-constraints/agent-constraints.sepzok.json'),
        join(opts.cwd ?? process.cwd(), 'dist/agent-constraints/agent-constraints.sepzok.json'),
        join(SCRIPT_DIR, '../../public/agent-constraints/agent-constraints.sepzok.json'),
      ]
  for (const path of candidates) {
    if (existsSync(path) && statSync(path).isFile()) return path
  }
  return null
}

export function buildAgentsMd(opts) {
  const packLine = opts.hasConstraintPack
    ? '有同一份官方约束包（示例和流程）时，读 `studio/agent-constraints.sepzok.json`。按 id 读 `body`，不要调用 `read_platform_example`。'
    : '官方约束包未镜像到本目录。改 create-app 返回的 \`filesDir\` 与同级 \`meta.json\`。'

  return `${AGENT_KIT_MARKER}

# 本机应用库

这是 Sepzok 本机应用库。本文件由本机服务写入；带标记时会被覆盖。

## 登记新应用

不要自造 id、不要手写 \`index.json\`、不要把新建文件夹当成新应用。

\`\`\`bash
node create-app.mjs --name 应用名称
\`\`\`

标准输出是 JSON：\`{ id, name, filesDir, root, dataRoot }\`。之后改 \`filesDir\`（常见 \`index.html\` + \`styles.css\` + \`main.js\`）以及同级 \`meta.json\`（图标 / 简介；应用间能力按需要再写）。宿主已分区时 \`root\` 可能是 \`workspaces/<applied>/\`，不要假定一定在本目录顶层的 \`apps/\`。

不要传入 \`--id\`。名称不能为空，最多 64 个字。改名字可改 \`meta.json\` 的 \`name\`，不要手改 \`index.json\` 冒充登记。

## meta.json（第一版必写）

与 \`files/\` 同级：\`apps/{id}/meta.json\`（宿主分区后在 create-app 返回的 \`root\` 下）。\`create-app\` 已写入默认图标 \`note\`；**第一版必须换成贴合题材的目录图标**，并补简介。

\`\`\`json
{
  "icon": { "kind": "catalog", "id": "music", "color": "#e8f7ff", "background": "#1a2a3a" },
  "description": "一两句说明"
}
\`\`\`

- \`icon.kind\` 固定 \`catalog\`；\`id\` 必须是目录图标之一：\`bell book briefcase calendar camera cart chat checklist clock cloud code coffee compass fitness folder food heart home map mic music note photo pill plus receipt settings star tag tools travel wallet work\`（也可用 \`popal\`，一般留给吉祥物场景）。
- \`verify-app\` 会检查合法 \`icon\`。不要把图标推给用户去随造里点。

## 应用间能力（按题材 / 计划选用，不是必做）

两条都可用，**只在应用确实需要时再写**；普通单机工具可以两边都不写。

1. **可供调用（被别人 / 长按 / 包包点）** → \`meta.json\` 写 \`quickActions\`（最多 6；\`id\` 小写 slug；\`label\` 短纯文本）和/或 \`ports\`（\`direction: "input"\`），并在 \`main.js\` 启动时 \`sepzok.quickAction.consume()\` 一次（有 quickActions 时）。读约束包 \`home-quick-actions\` / \`light-app-action-provide\`。**没有这两项的应用不会出现在 \`list_capabilities\` / 创作动作芯片里**。
2. **去调用已装轻应用动作** → \`meta.json\` 写 \`requestedCapabilities\`（\`connectionId\` 为 \`pkg:\` / \`light:\`，勿自造 id），并在代码里 \`sepzok.capability.invoke\`。读约束包 \`light-app-action-invoke\`。连接 id 来自对方的 \`packageKey\`（\`pkg:\` + key）或 \`light:\` + app id。

已声明却缺 \`consume\` / \`invoke\` 时 \`verify-app\` 会红；未声明则不拦。

## 本机/互联 · 互联应用列表

配对后对方在「互联」里看到的应用列表，靠 \`meta.json\` 的 \`packageKey\`（\`create-app\` 已写入 \`sepzok.user.{id}\`）以及 \`files/\` 可导出。**不要求** \`quickActions\` / \`ports\`。不要删掉 \`packageKey\`。

## 改文件、版本与验证

用你自己的编辑工具改上述 \`filesDir\`，并改同级 \`meta.json\`。不要假装调用 Studio 的 \`write_file\` / \`edit_file\` / \`ask_user\` / \`finish\` / \`set_icon\`。

### 版本（与 Studio 同盘）

可检查点 / 历史版本落在 \`apps/{id}/versions/\`，与手机 Studio \`list_app_versions\` / \`commit_app_version\` / \`restore_app_version\` 同一份。外部改完可用的一版或用户要留检查点时必须记下：

\`\`\`bash
node version-app.mjs commit --app <id> --label 检查点说明
node version-app.mjs list --app <id>
node version-app.mjs restore --app <id> --version <list 里的 id>
\`\`\`

不要只改文件不 commit。还原后还须再跑验证。

### 当前应用（DSH「我的」）

在 DSH「我的」点选或新建后，根目录会有 \`.dsh-active-light-app.json\`（以及 \`.dsh-develop-session.json\`）。中栏 Cursor 发送时会把其中的 \`appId\` / \`filesDir\` 拼进用户原文。只改该 \`filesDir\` 与同级 \`meta.json\`。

### 验证

写完或改完后必须在本目录跑验证（与 Studio 同合同的 meta / 语法 / 预览 / 测试门）。声称做完前用 \`--require-tests\`（须有 \`tests/ui.js\` 且绿）：

\`\`\`bash
node verify-app.mjs --app <id> --require-tests
\`\`\`

可选：\`--only meta|syntax|preview|test\`。不加 \`--require-tests\` 时，没有 \`tests/\` 则 JSON 里 \`tests\` 为 \`"skipped"\`，不代表测试已通过。标准输出是 JSON；退出码非 0 表示未过。

验证器 / 版本 CLI 依赖本机 Sepzok 源码树（Vite / \`npm run dev:macos-store\` 播种时写入路径）。若报 \`verifier_missing\` / \`versioner_missing\`，先在源码仓开开发宿主让 kit 重写，或到源码仓跑 \`npm run sepzok-data:verify\` / \`npm run sepzok-data:version\`。

## 和手机 Studio 的关系

创作方式包：\`studio/official.app.json\`（id \`official.app\`）。系统提示：\`studio/system-prompt.md\`（已对照改写，不是手机那份原文）。

这里不是 Studio 宿主工具环：问用户用当前对话。验证走 \`verify-app.mjs\`，版本走 \`version-app.mjs\`，不要口头声称已 \`check_preview\` / \`commit_app_version\` / \`set_icon\`。

${packLine}

\`harness/rules\`、\`harness/sessions\` 是用户本机偏好，不是官方创作方式。
`
}

/**
 * Write host-owned agent files into a sepzok-data root.
 * @param {string} root
 * @param {{ cwd?: string, constraintPackPath?: string, createAppSource?: string, repoRoot?: string }} [opts]
 */
export function ensurePocketDataAgentKit(root, opts = {}) {
  mkdirSync(root, { recursive: true })
  const createSrc =
    opts.createAppSource ?? join(SCRIPT_DIR, 'sepzok-data-app-create.mjs')
  const createDest = join(root, 'create-app.mjs')
  if (shouldWriteHostFile(createDest, CREATE_APP_MARKER)) {
    copyFileSync(createSrc, createDest)
  }

  const repoRoot = opts.repoRoot ?? defaultRepoRootFromKitModule()
  const verifyDest = join(root, 'verify-app.mjs')
  // Always rewrite launchers so absolute checkout paths stay current.
  writeFileSync(verifyDest, buildVerifyAppLauncherSource(repoRoot))
  const versionDest = join(root, 'version-app.mjs')
  writeFileSync(versionDest, buildVersionAppLauncherSource(repoRoot))

  mkdirSync(join(root, 'studio'), { recursive: true })

  const packSrc = findConstraintPackSource(opts)
  let hasConstraintPack = existsSync(join(root, CONSTRAINT_PACK_REL))
  if (packSrc) {
    copyFileSync(packSrc, join(root, CONSTRAINT_PACK_REL))
    hasConstraintPack = true
  }

  const officialDest = join(root, OFFICIAL_APP_PACK_REL)
  if (shouldWriteHostFile(officialDest, OFFICIAL_APP_PACK_MARKER)) {
    writeFileSync(officialDest, `${JSON.stringify(buildDesktopOfficialAppPack(), null, 2)}\n`)
  }

  const promptSrc = join(SCRIPT_DIR, 'sepzok-data-studio-prompt.md')
  const promptDest = join(root, SYSTEM_PROMPT_REL)
  if (shouldWriteHostFile(promptDest, SYSTEM_PROMPT_MARKER)) {
    copyFileSync(promptSrc, promptDest)
  }

  const agentsDest = join(root, 'AGENTS.md')
  if (shouldWriteHostFile(agentsDest, AGENT_KIT_MARKER)) {
    writeFileSync(agentsDest, buildAgentsMd({ hasConstraintPack }))
  }

  return {
    createApp: existsSync(createDest),
    verifyApp: existsSync(verifyDest),
    versionApp: existsSync(versionDest),
    agentsMd: existsSync(agentsDest),
    constraintPack: hasConstraintPack,
    officialApp: existsSync(officialDest),
    systemPrompt: existsSync(promptDest),
    repoRoot,
  }
}
