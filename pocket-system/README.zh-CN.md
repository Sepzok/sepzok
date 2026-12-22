# 随造宿主

[English](README.md) · **简体中文**

[GitHub Pages 开源在线演示 · 免登录](https://sepzok.github.io/?lang=zh) · [下载与上手](../README.zh-CN.md) · [安全问题](../SECURITY.md) · [参与贡献](../CONTRIBUTING.md)

克隆完整仓库，使用 Node.js 22，在 `pocket-system/` 目录下执行以下命令。仓库内的渠道清单通过 `sepzok-plugins/` 的 Git 目录树标识锁定插件版本。单独检出的外部插件仓库仍使用提交标识。

## 记录与附件

[对象库指南](docs/records.zh-CN.md) · [随手记示例](examples/notes.sepzok.json)

执行 `npm ci` 后，用 `npm run test:records` 测试记录和附件。要运行 IndexedDB 集成测试，请先安装 Chrome，再依次执行 `npm ci --prefix e2e` 和 `node --test e2e/indexed-db-vfs.test.mjs`。

执行 `npm run build:oss-x` 后，通过本机 HTTP 服务提供 `dist/` 中的文件。静态版和开发版使用不同的存储方式。

## 构建 Android 调试版

开发时可以在桌面浏览器中预览。涉及设备能力的功能，请在 Android 应用中测试。

准备 Node.js 22、JDK 21、Android SDK 和 Gradle，设置好 `JAVA_HOME` 与 `ANDROID_HOME`。

```bash
npm ci
VITE_CHANNEL_ID=android-oss-sideload npm run sync:android
cd apps/mobile-shell/android
gradle :app:assembleDebug
# 安装包位于 app/build/outputs/apk/*/debug/
```

`sync:android` 会生成模块配置、构建网页端，再把构建结果复制到 Android 资源目录。改动网页端后请重新执行。

调试版使用调试密钥签名。正式签名和商店提交由发布者自行处理。详见 [Android 应用说明](apps/mobile-shell/README.md)。

### 可选的播放器模板

插件目录不含预编译的安装包。完成上述同步后，进入 `apps/mobile-shell/android`，使用同一套工具单独检查播放器模板。

```bash
VITE_CHANNEL_ID=android-player-oss-x-sideload gradle -Ppocket.channelBuild=generated/channel-build-oss-x.json :player-template:assembleDebug
```

构建时会检查模板中是否残留发布方信息。调试包位于 `player-template/build/outputs/apk/debug/`。另见[离线键盘词典的版本与许可](LICENSES.md#offline-keyboard-dictionary)。

## 运行检查

在 `pocket-system/` 目录执行 `npm ci` 和 `npm ci --prefix e2e`，然后运行以下检查。

```bash
npx tsc -b
npm run plugin:manifests
npm run plugin:check
npm run plugin:test
npm run check:kernel-boot
npm run agent:test
npm run lint
```

浏览器测试步骤见[网页端测试指南](docs/WEB_E2E.md)。

## 目录结构

| 目录 | 内容 |
| --- | --- |
| `src/` | 应用库、创作助手、设置和能力内核 |
| `plugins/` | 宿主能力插件，每个插件有独立目录和 `plugin.json` |
| `packages/plugin-tools/` | 插件生成、接口校验和边界检查 |
| `apps/mobile-shell/` | Android 应用、WebView 宿主和原生接口 |
| `apps/ios-shell/` | iOS 开发版 |
| `gateway/` | 调用网关接口和桌面开发实现 |
| `docs/` | [能力内核](docs/CAPABILITY_KERNEL.md)、[插件开发](docs/PLUGIN_AUTHORING.md)和[各端功能](docs/PRODUCT_SURFACE.md) |
| `vendor/` | 自有素材和场景包，以及端侧引擎接入目录 |
| `e2e/` | [浏览器自动化测试](docs/WEB_E2E.md) |

## 离线素材与示例

八个核心素材模块可在本地运行。要在构建前安装可选素材包，或从分享文件还原独立示例，请阅读[离线素材与可选插件](docs/asset-kits.md)。

## 安装轻应用

支持导入的安装版可以使用预置应用，也可以通过 `.sepzok.json` 文件、剪贴板或同一网络中的附近设备打开应用。宿主无法验证导入文件的来源。由此安装的应用在沙箱内运行，不能访问宿主设置或其他应用。不支持通过链接或远程请求安装。详见[威胁模型](docs/THREAT_MODEL.md)。

## 业务接口网关

业务接口凭据保存在设备上的网关中，轻应用和导出包都不包含凭据。桌面开发时可运行 `npm run gateway` 启动仅监听本机的网关。详见[安全约定](gateway/SECURITY.md)和[网关说明](gateway/README.md)。

## 技术栈

网页端使用 Vite、React、TypeScript 和 IndexedDB，Android 端使用 Kotlin，浏览器测试使用 Playwright。

## 构建依赖

Workbox Build 使用 `globSync` 查找需要离线缓存的文件。当前通过 npm 固定使用 glob 14.0.7。待 Workbox 声明的依赖范围包含已修复的版本后，先对比新旧版本生成的预缓存清单，并验证断网后能重新加载页面，再移除版本覆盖。
