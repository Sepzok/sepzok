[English](README.md) · **简体中文**

在 GitHub Pages 打开 **[https://sepzok.github.io/](https://sepzok.github.io/?lang=zh)**，免登录体验随造开源版。

**Android 1.0.366** · [开源版 APK](https://github.com/Sepzok/sepzok/releases/download/v1.0.366/sepzok-android-oss.apk) · [开源实验版 APK](https://github.com/Sepzok/sepzok/releases/download/v1.0.366/sepzok-android-oss-x.apk) · [校验值](https://github.com/Sepzok/sepzok/releases/download/v1.0.366/SHA256SUMS)

![随造 · 你的应用，你说了算。一部手机，做出合你心意的应用。加上端侧 AI，离线也能用。](.github/sepzok-zh-CN.png)

<img align="right" width="128" alt="开源演示首页的应用示例" src=".github/screenshots/zh-CN-demo.png">

# 随造社区版

随造让你用一部手机做出自己想用的应用。说出需求，预览第一版，再把不顺手的地方改成你习惯的样子。你也可以直接编辑代码。

在演示首页打开「语音账本」，用文字记几笔账，无需密钥。用 AI 生成或修改应用时，需[接入自己的模型](#用自己的模型创作)，服务商可能收费。

演示页面使用 `open.sepzok.com`，这是本仓库 [GitHub Pages](https://github.com/Sepzok/sepzok/tree/gh-pages) 绑定的[自定义域名](https://github.com/Sepzok/sepzok/blob/gh-pages/CNAME)。

<br clear="right">

[下载网页版](https://github.com/Sepzok/sepzok/releases/download/v1.0.366/sepzok-web.zip) · [从源码构建](#从源码构建) · [构建 Android 版](pocket-system/README.zh-CN.md#构建-android-调试版)

## 从一句需求到用上自己的应用

下面四张图来自开源演示的手机网页，记录了同一个应用从创作到运行的过程。点图可以放大。

| 第一步 · 说出需求 | 第二步 · 预览 |
| :---: | :---: |
| [<img src=".github/screenshots/zh-CN-create.png" width="237" alt="做一个徒步喝水计数器，目标是两升">](.github/screenshots/zh-CN-create.png) | [<img src=".github/screenshots/zh-CN-preview.png" width="237" alt="第一版有每杯 250 毫升和撤销两个按钮">](.github/screenshots/zh-CN-preview.png) |
| **第三步 · 对话修改** | **第四步 · 运行** |
| [<img src=".github/screenshots/zh-CN-edit.png" width="237" alt="请随造在杯子旁加一个 350 毫升的水壶按钮">](.github/screenshots/zh-CN-edit.png) | [<img src=".github/screenshots/zh-CN-run.png" width="237" alt="运行第二版，两种容量都能选，已喝 1300 毫升">](.github/screenshots/zh-CN-run.png) |

一杯加三壶，一共 **1300 毫升**。点「撤销」，减掉的就是最后一次喝的量。这个计数器只记一次徒步，每次打开从零开始。

## 手机打包与端侧 AI

用**开源版**就能在手机上创作和运行应用。想把应用打包发给朋友，可以用[开源实验版](pocket-system/docs/DISTRIBUTION.md#android-oss-x-sideload)生成独立 APK，朋友无需安装随造就能使用。两个版本可以在同一部手机上共存。

在开源实验版里，做好的应用还可以调用**端侧 AI**，离线识别语音或生成文字。这项实验功能需要在每台运行应用的设备上先安装兼容的引擎和模型。上面的网页演示在创作时使用了在线模型。

源码由你保留。支持导出的版本还可以把应用保存为单个 `.sepzok.json` 文件，方便分享和继续修改。

<details>
<summary>无需密钥，试试三个示例</summary>

### 试试语音账本

在网页版首页选择「语音账本」→「打开我的账本」。直接输入文字即可试用，无需密钥或麦克风。

1. 在账本中输入 **早饭八块，午饭二十三，打车十八，晚上买菜四十六**。
2. 核对四笔支出，合计应为 **95 元**。
3. 把草稿里的打车费改为 **16 元**，合计应变为 **93 元**。核对无误后再确认记账。

### 再试两个小应用

- **[缎带裁剪题](https://sepzok.com/community/start.html)**。两卷缎带，每卷长 330 厘米。要剪出三段 165 厘米和两段 50 厘米，不能拼接，先不计损耗。为什么每卷只短 1 厘米，就要多买一卷？
- **[四个按键，一支乐队](https://sepzok.com/promo/tap-band/play.html?lang=zh)**。在浏览器里演奏四种乐器，也可以先[看一段 22 秒的短片](https://sepzok.com/projects.html?lang=zh#tap-band)。

</details>

## 在本机运行网页版

从[下载页](https://github.com/Sepzok/sepzok/releases/latest)获取 `sepzok-web.zip`，页面还提供 SHA-256 校验值。解压后在解压目录打开终端，使用 Python 3 执行以下命令。Windows 上可以将 `python3` 换成 `py -3`。

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory site
```

浏览器打开 [http://127.0.0.1:4173/](http://127.0.0.1:4173/)。按 Ctrl+C 停止服务。如果只想试试独立示例，直接打开与 `site` 文件夹同级的 `counter.html` 即可。这个计数器无需启动服务、联网或接入模型。[查看计数器源码](pocket-system/vendor/sepzok-samples/hello-official.sepzok.json)。

### 不用模型也能试用对象库

在下载版中选择「去发现」→「新建随手记示例」。写一条便笺，附上一个小文本文件并保存。刷新页面，重新打开刚才的随手记，看看附件是否还在。再新建一份随手记，里面应该是空的。

下载版通过 IndexedDB 在本机保存数据。再次访问时，请使用同一浏览器和用户配置，并保持地址和端口不变。在线版与本机运行的版本各自保存数据。重要内容请另行备份。

[记录与附件指南](pocket-system/docs/records.zh-CN.md) · [随手记源码](pocket-system/examples/notes.sepzok.json)

## 用自己的模型创作

在设置中填入允许浏览器访问的 OpenAI 兼容接口、支持工具调用的模型和自己的密钥。试着输入下面这句话。

> 做一个购物清单，每件商品可以填数量和单价。勾选商品时，自动计算已选商品的总价。

模型服务商会收到你的请求和相关应用上下文，可能会收费。不要把密钥写入源码、前端构建变量或分享包。截图时也请遮盖密钥。

## 从源码构建

在 macOS、Linux 或 WSL 中准备 Git、Bash、Node.js 22 和 npm，确保系统支持符号链接。克隆一次即可取得宿主、插件和渠道清单。开发检查需要 Git 索引，直接下载源码压缩包会缺少该索引。

```sh
git clone https://github.com/Sepzok/sepzok.git
cd sepzok/pocket-system
npm ci
SEPZOK_PLUGIN_LOCK_VERIFY=1 npm run plugin:check
npm run test:records
npm run build:oss-x
npm run dev:oss-x
```

打开终端显示的本机地址。网页版与 [Android 版](pocket-system/README.zh-CN.md#构建-android-调试版)在文件导入、设备权限和分享功能上有所不同。仓库不提供托管账号、线上后端服务或正式签名密钥。需要服务提供者编码的导出功能由运营者自行配置 `VITE_AIGC_PROVIDER_CODE`。

## 阅读源码

| 方向 | 从这里开始 |
| --- | --- |
| 创作工具 | [模型工具调用、文件编辑与预览](pocket-system/src/lib/agent/) |
| 运行环境 | [应用沙箱与宿主接口](pocket-system/src/lib/runtime/) · [威胁模型](pocket-system/docs/THREAT_MODEL.md) |
| Android | [网页容器与原生能力](pocket-system/apps/mobile-shell/) |
| 扩展开发 | [插件开发](pocket-system/docs/PLUGIN_AUTHORING.md) · [插件接口约定](pocket-system/docs/plugin-contract/README.md) · [插件目录](sepzok-plugins/plugins/) · [渠道清单](sepzok-channels/channels/) |
| 测试 | [运行检查](pocket-system/README.zh-CN.md#运行检查) |

## 参与贡献

遇到问题可以[提交缺陷报告](https://github.com/Sepzok/sepzok/issues/new/choose)，有新功能建议可以[撰写提案](proposals/README.md)。仓库只接受书面提案形式的合并请求。安全问题请[私下报告](SECURITY.md)。

[贡献指南](CONTRIBUTING.md) · [项目治理](GOVERNANCE.md) · [行为准则](CODE_OF_CONDUCT.md) · [更新记录](CHANGELOG.md)

## 许可

项目自有代码采用 [MIT 许可](LICENSE)，包括[绘图工具](pocket-system/vendor/sepzok-draw/)和[示例应用](pocket-system/vendor/sepzok-samples/)。社区版保留体素引擎的接入代码，不包含引擎本身。llama.cpp、stable-diffusion.cpp、npm 软件包和 Android 库等第三方组件均按各自的许可使用。

[第三方声明](THIRD_PARTY_NOTICES.txt) · [许可详情](pocket-system/LICENSES.md) · [商标说明](TRADEMARK.md)
