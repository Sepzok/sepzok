# 随造社区版

用自然语言制作计时器、购物清单、记账工具等轻应用。仓库包含网页端、Android 宿主、插件和渠道清单。[English](README.md)

[![四个按键，一支乐队 · 播放 22 秒短片](https://sepzok.com/promo/tap-band/cover-zh.jpg)](https://sepzok.com/projects.html?lang=zh#tap-band)

[看短片 · 22 秒](https://sepzok.com/projects.html?lang=zh#tap-band) · [亲手试试这支乐队](https://sepzok.com/promo/tap-band/play.html?lang=zh)

**[两卷缎带，剪得出这五段吗？](https://sepzok.com/community/start.html)** 做挂饰要三段 165 厘米、两段 50 厘米的缎带，不能拼接，先不计损耗。把每卷长度从 330 厘米改成 329 厘米，看看哪一段放不下。试玩无需密钥。再用随造做个自己的裁剪工具，拿同一张清单验一验。

## 不编译，直接试用

1. 在[下载页](https://github.com/Sepzok/sepzok/releases/latest)选择 `sepzok-web.zip`，解压到本地。
2. 直接打开 `counter.html`，试试加一和清零。这是一个独立示例，不需要模型或网络。
3. 要启动随造，在解压目录打开终端，使用 Python 3 执行下方命令。Windows 可将 `python3` 换成 `py -3`。

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory site
```

打开 [http://127.0.0.1:4173/](http://127.0.0.1:4173/)。按 Ctrl+C 停止。请勿直接双击网页端的 index.html。

**试用对象库无需模型密钥。** 选择「去发现」→「新建随手记示例」，写一条便笺，附上一个小文本文件，保存后刷新页面，再打开「随手记」。每次新建的随手记都有独立数据。下载版把数据保存在当前浏览器的 IndexedDB 中，重新访问时请沿用原来的网址和端口。

[用 records.js 开发轻应用](pocket-system/docs/records.zh-CN.md) · [示例源码](pocket-system/examples/notes.sepzok.json)

**用模型创作**

从底栏菜单进入设置，填入允许浏览器访问的 OpenAI 兼容接口、支持工具调用的模型和你自己的密钥。回到首页，试试输入“做一个购物清单，能勾选并计算总价”。模型服务商会收到请求内容和相关应用上下文，可能产生费用。请勿在源码、前端构建变量、截图或反馈中包含密钥。

## 开发和贡献

准备 Git、Bash、Node.js 22 和 npm。推荐 macOS、Linux 或 WSL，需要支持符号链接。开发检查依赖 Git 索引，请使用克隆方式获取源码。

```sh
git clone https://github.com/Sepzok/sepzok.git
cd sepzok/pocket-system
npm ci
SEPZOK_PLUGIN_LOCK_VERIFY=1 npm run plugin:check
npm run test:records
npm run build:oss-x
npm run dev:oss-x
```

浏览器打开终端打印的本机地址。构建网页端用 `npm run build:oss-x`。网页版用于试用，请勿依赖它长期保存数据。导入文件、设备权限和分享等能力与安装版有差异。需要服务提供者编码的导出功能由运营者配置自己的 `VITE_AIGC_PROVIDER_CODE`。社区版未预置运营身份。

[Android 构建](pocket-system/README.md#android-debug-build) · [插件开发](pocket-system/docs/plugin-contract/README.md) · [报告问题](https://github.com/Sepzok/sepzok/issues/new/choose) · [提交提案](CONTRIBUTING.md) · [私密报告安全问题](SECURITY.md)

代码采用 [MIT 许可](LICENSE)，[第三方内容](THIRD_PARTY_NOTICES.txt)按各自许可使用。[商标](TRADEMARK.md)单独保留。
