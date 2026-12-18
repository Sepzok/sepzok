# 插件合同（阶段 1）

渠道装哪些插件，由 `channels/*.json` 决定。能力是开还是关，从插件的 `provides` 推导，不再手写一份能力表。

公开插件在 `sepzok-plugins`，渠道清单在 `sepzok-channels`。宿主通过 `plugins/` 和 `channels/` 两个符号链接读取。渠道清单只选用公开插件。

## 实验渠道上的首页档

首页档位由插件通过扩展点 `home.tier` 提供。没有任何 `home.tier` 行时，首页只显示本机应用列表。我的设备档来自 `node-base`，互联档来自 `node-linked`。

核心渠道（渠道 id 不含 `oss-x`）不装节点、投屏、附近传输、局域网房间，首页没有这两档。实验渠道（渠道 id 含 `oss-x`）里，开源网页渠道 id 是 `web-oss-x`，脚本是 `npm run dev:oss-x` 与 `npm run build:oss-x`。开源实验安卓侧载清单是宿主 `channels/android-oss-x-sideload.json`，预览清单 `android-oss-x-release` 在组装仓 `channels/`。这三份装上下面九个插件。播放器实验渠道 `android-player-oss-x-sideload` 不装这九个。

九个插件 id：`lan-core`、`node-base`、`node-nearby`、`node-mine`、`node-mesh`、`node-linked`、`node-hosted`、`cast-display`、`nearby-transfer`。

局域网房间是插件 `lan-core`，能力 id 是 `lan.rooms`。

Mac 本机进程：`npm run dev:macos-shell` 只提供运行与存储；`npm run dev:macos-shell:oss-x` 才挂上副本。

## 和现有矩阵的差异

只有这些差异是预期的，其它格子必须一致：

- 画方块、立体、做游戏（`module.voxel`、`module.quoin`、`module.play`）在每个渠道都是关，包括开源实验版和预览。公开仓库里没有这三个模块的插件。能力表和插件 `provides` 不一致时检查失败。
- 开源这份差异表只记开源渠道。商业渠道的差异写在组装仓的合同里。
对照表在 [capability-map.json](capability-map.json)，预期差异在 [expected-diffs.json](expected-diffs.json)。

## 检查

Schema 在 `packages/plugin-tools/schema/`：`plugin.schema.json`、`api.schema.json`、`channel.schema.json`。

```bash
npm run plugin:check
npm run plugin:test
npm run plugin:manifests
```

插件清单（`plugin.json`、`api.json`）是来源。改完运行 `node packages/plugin-tools/bootstrap.mjs` 同步生成文件，再跑上面的检查。

## 内核点名

内核源码（`src/`，不含测试、生成文件、文案、预设、平台示例）里没有任何插件 id、厂商名、引擎名、模型名。词表由所有已发现根里的插件清单生成：连字符 id 按词边界计，单词 id 只计引号里的完整字面量，`ondevice-engine-`、`ondevice-model-`、`ai-preset-`、`ai-protocol-` 之后的专名按词计。命中数必须是 0，没有基线文件。`npm run plugin:check` 在只有开源仓、带组装仓、再加外部仓三种环境下都按所在环境的词表检查。

用户数据里存过的旧 id，由插件在清单里声明 `legacyIds`（`kind` 取 `officialTemplate`、`userSkin`、`hostPlugin`、`connectionId`、`hostApi`，字段 `from`、`to`），生成成 `src/lib/hostDataUpgrades/legacyIds.generated.ts`，数据升级的 `legacy-ids` 一步按表改写。只有开源仓的插件可以声明 `legacyIds`，组装仓与外部仓声明时检查失败。

## 外部插件仓

社区的插件可以放在本仓之外。一个外部仓的布局：

```text
my-plugins/
  sepzok-plugins.json      { "apiVersion": "1" }
  plugins/<id>/plugin.json
  channels/<channel>.json
```

发现顺序（`npm run plugin:roots` 列出结果）：

1. 本仓（角色 open）。
2. `SEPZOK_ASSEMBLY_ROOT` 指向的组装仓（角色 assembly）。
3. `SEPZOK_PLUGIN_ROOTS`：逗号分隔的绝对路径，每一项必须存在并带标记文件（角色 external）。
4. 与本仓同级、带标记文件的目录（角色 external）。

同一个插件 id 或渠道 id 出现在两个根里时检查失败，错误里写出两个目录。发现只代表列出；渠道文件 `plugins` 数组点名的插件才进安装包。外部渠道的网页包生成文件写在它所在根的 `generated/` 下，本仓和组装仓已提交的生成文件内容不变。

在外部目录创建插件：

```bash
npm run plugin:new -- my-capability capability --out /abs/path/my-plugins
SEPZOK_PLUGIN_ROOTS=/abs/path/my-plugins npm run plugin:roots
SEPZOK_PLUGIN_ROOTS=/abs/path/my-plugins npm run plugin:check
```

外部插件的网页代码通过模块名 `sepzok-plugin-api` 使用宿主接口；相对路径只能指向插件自己的目录，越出目录时 `plugin:check` 失败。`npm run plugin:tsconfig` 生成 `tsconfig.external.json`，`tsc -p tsconfig.external.json` 检查所有非开源根里的插件网页源码。

外部 Android 渠道：渠道文件 `platform` 为 `android`，`region` 取 `oss` 或 `oss-x`，`distribution` 为 `open`，并声明非空的 `gradleFlavors`。它的构建文档单独写在外部根的 `generated/android/channel-build-<渠道 id>.json`，是对应开源地区文档加上这个渠道占用的 flavor 与插件模块，本仓和组装仓已提交的文档内容不变。

```bash
npm run android:external -- <渠道 id> --write-only   # 只写构建文档
npm run android:external -- <渠道 id> --check        # 比对磁盘文档
npm run android:external -- <渠道 id>                # 写文档并执行 gradle，默认 :app:assemble<Flavor>Debug
npm run android:external -- <渠道 id> --release --task <gradle 任务>
```

外部插件的 Kotlin 模块用相对 `apps/mobile-shell/android` 的路径写进文档，路径随本机目录而变，换机器后重新运行 `--write-only`。外部插件不能声明 `bridgeRole`；渠道装了带角色的开源插件时，角色成员写在外部根的 `generated/web/pluginBridgeRoles.extra.ts`。

信任边界：外部插件会在宿主进程里运行原生代码。安装包只包含渠道点名的插件；构建者要自己读过点名的每个外部插件，再把外部仓放进 `SEPZOK_PLUGIN_ROOTS`。

## 计数基线

本目录的 JSON 是检查对照的数字。一行一个键，键名按字母排序，方便文本合并。

当前数高于记录时，`npm run plugin:check` 失败，并列出文件和行。集中登记、`:has` 已知命中这两份在当前数低于记录时仍然通过，并打印「请降低基线」。把记录写成更小的实测值：

```bash
npm run plugin:ratchet -- --lower
```

这条命令只改下面两份。任一键的新值大于记录时，两份都保持原样。清单里还没有的键按 0 计，新出现的计数键要等同一次改动把记录补上。单个插件的前端体积上限不在这里记录，写在它自己的清单字段 `webBytesMax` 里（见下文）。

- `central-registry-count.json`：内核手写宿主单元、`hostSpaces` 键、`HostPluginKind` 成员、`HostPlugin` 可选字段、`HostRuntimeInput` 字段。
- `layout-has-known.json`：已经记下的 `:has` 选择器。新选择器没有记录时检查失败。

插件前端体积：清单里可选字段 `webBytesMax`（正整数，字节数）是该插件 `web/` 下非测试源码（`.ts`、`.tsx`、`.js`、`.jsx`、`.css`、`.mjs`）的总字节上限。实测超过上限时检查失败，错误里给出插件 id、实测与上限。没有声明的插件不计量。字段不是正整数时检查失败。

另外三份在计数升高或降低时都失败，把文件改成实测值后检查才通过：

- `bridge-method-count.json`：`PocketBridge.kt` 上 `@JavascriptInterface` 的个数，字段 `pocketBridge`。
- `mode-call-count.json`：档位函数调用的文件数 `files` 和调用数 `calls`。
- `pocket-bridge-edition-caps.json`：`PocketBridge.kt` 里 `EditionCaps.` 的出现次数，字段 `calls`。

`public-surface.json` 与 plugin-api 公开面逐字节相同。导出有变化时重新生成这份报告，否则检查失败。

`capability-map.json` 和 `expected-diffs.json` 是渠道能力投影，由 `node packages/plugin-tools/bootstrap.mjs` 写出。上文「和现有矩阵的差异」说明这两份。
