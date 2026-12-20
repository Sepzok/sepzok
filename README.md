# Sepzok · 随造

Build small web apps in plain language and run them in a sandbox. Sepzok combines a React and TypeScript app studio, a local-first runtime, an Android WebView host and a plugin API. Bring your own tool-calling model through an OpenAI-compatible endpoint.

随造是一套开源的 AI 轻应用创作工具和运行环境。你可以用自然语言描述想做的工具，预览和修改生成的应用，也可以直接读源码、接入自己的模型或编写插件。

[下载社区版 · Download](https://github.com/Sepzok/sepzok/releases/latest) · [中文上手](README.zh-CN.md) · [Android build](pocket-system/README.md#android-debug-build) · [Plugin API](pocket-system/docs/plugin-contract/README.md) · [Security](SECURITY.md)

[![Four buttons. One band. Watch the 22-second film](https://en.sepzok.com/promo/tap-band/cover-en.jpg)](https://en.sepzok.com/projects.html?lang=en#tap-band)

[Watch Tap Band · 22 seconds](https://en.sepzok.com/projects.html?lang=en#tap-band) · [Play the four instruments](https://en.sepzok.com/promo/tap-band/play.html?lang=en)

**[Can you cut five pieces from two rolls?](https://en.sepzok.com/community/start-en)** A hanging decoration needs three 165 cm ribbons and two 50 cm ribbons. No joins, no cutting loss. Change the roll length from 330 to 329 cm and see which piece no longer fits. Try it without an API key, then use the same test on a planner you build in Sepzok.

## Try it without building

Download **sepzok-web.zip** from [Releases](https://github.com/Sepzok/sepzok/releases/latest). Unzip it and run this command inside the extracted folder with Python 3:

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory site
```

Open [localhost](http://127.0.0.1:4173/). On Windows use `py -3` in place of `python3`. Stop the server with Ctrl+C. To see a small app without an API key, open `counter.html` beside the site folder. It runs on its own without a server. The release includes SHA-256 checksums.

### Try the object store without a model

Open **Discover → Create a sample notebook**. Save a note with a small text file, reload the page and reopen **随手记**. Each new notebook has its own data. The static build stores it in IndexedDB for this browser and origin. Use the same host and port when you come back.

[Build with records.js](pocket-system/docs/records.md) · [中文对象库指南](pocket-system/docs/records.zh-CN.md) · [Notebook source](pocket-system/examples/notes.sepzok.json)

## Build from source

Use Node.js 22, npm, Git and Bash on macOS, Linux or WSL. Clone once with symlinks enabled. The host, plugins and channels are included. Use Git for development because the checks read its index. GitHub's automatic source ZIP does not include that index.

```sh
git clone https://github.com/Sepzok/sepzok.git
cd sepzok/pocket-system
npm ci
SEPZOK_PLUGIN_LOCK_VERIFY=1 npm run plugin:check
npm run test:records
npm run build:oss-x
npm run dev:oss-x
```

Open the loopback URL printed by Vite. Choose Settings from the bottom menu. Configure a model endpoint that accepts browser requests, a tool-calling model and your own key. Try “Build a grocery checklist with a running total.” Model calls send your inputs and relevant app context to the provider and may incur charges. Never put credentials in source, Vite variables, screenshots or a shared build.

The web edition is a playground. Do not depend on it for durable storage. File import, device permissions and sharing differ from the installed Android app. No hosted account, production signing keys or hosted backend are included. For exports requiring a producer ID, operators must configure their own `VITE_AIGC_PROVIDER_CODE`; this build supplies no default identity.

## Explore the code

| Start here | What to look for |
| --- | --- |
| [Studio](pocket-system/src/lib/agent/) | Tool calls, file changes, previews and checks |
| [Runtime](pocket-system/src/lib/runtime/) | App sandbox and host bridges |
| [Android](pocket-system/apps/mobile-shell/) | WebView integration and native capabilities |
| [Plugins](sepzok-plugins/plugins/) and [channels](sepzok-channels/channels/) | What each build can do |
| [Counter source](pocket-system/vendor/sepzok-samples/hello-official.sepzok.json) | A complete small app with no network dependency |
| [Threat model](pocket-system/docs/THREAT_MODEL.md) | Trust boundaries and limitations |

## Participate

[Report a bug](https://github.com/Sepzok/sepzok/issues/new/choose) or [propose a feature](proposals/README.md). Pull requests are for written proposals. Read [Contributing](CONTRIBUTING.md), [Governance](GOVERNANCE.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). Report security issues [privately](SECURITY.md).

[MIT](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.txt) · [Additional licenses](pocket-system/LICENSES.md) · [Trademarks](TRADEMARK.md) · [Changes](CHANGELOG.md)

The MIT license covers first-party code, including the [drawing tools](pocket-system/vendor/sepzok-draw/) and [sample apps](pocket-system/vendor/sepzok-samples/). The voxel engine is absent from this distribution, although integration code remains. Third-party code, including llama.cpp, stable-diffusion.cpp, npm packages and Android libraries, retains its [own licenses](pocket-system/LICENSES.md).
