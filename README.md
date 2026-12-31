**English** · [简体中文](README.zh-CN.md)

Explore the open-source demo on GitHub Pages at **[https://sepzok.github.io/](https://sepzok.github.io/)** without signing in.

**Android 1.0.366** · [Open Source APK](https://github.com/Sepzok/sepzok/releases/download/v1.0.366/sepzok-android-oss.apk) · [Experimental APK](https://github.com/Sepzok/sepzok/releases/download/v1.0.366/sepzok-android-oss-x.apk) · [SHA-256](https://github.com/Sepzok/sepzok/releases/download/v1.0.366/SHA256SUMS)

![Sepzok — Your apps. Your call. Build custom apps on your phone. Add on-device AI that works offline.](.github/sepzok-en.png)

<img align="right" width="128" alt="Ready-to-use examples on the demo home screen" src=".github/screenshots/en-demo.png">

# Sepzok

Build an app on the phone you’ll use it on. Describe what you need, preview the result, then change the details that make it yours. You can edit the code, too.

In the demo, open **Voice Ledger** and type a few expenses without an API key. To generate or edit an app with AI, [connect your own model](#create-an-app-with-your-own-model). Your provider may charge for requests.

GitHub Pages serves the demo at `open.sepzok.com`, the [custom domain](https://github.com/Sepzok/sepzok/blob/gh-pages/CNAME) for the [gh-pages branch](https://github.com/Sepzok/sepzok/tree/gh-pages).

<br clear="right">

[Web ZIP](https://github.com/Sepzok/sepzok/releases/download/v1.0.366/sepzok-web.zip) · [Build from source](#build-from-source) · [Build for Android](pocket-system/README.md#android-debug-build)

## From idea to working app

These screenshots show one app in the mobile web demo. Tap any image to enlarge it.

| 1. Describe | 2. Preview |
| :---: | :---: |
| [<img src=".github/screenshots/en-create.png" width="237" alt="Request a water tracker for a hike with a 2 L goal">](.github/screenshots/en-create.png) | [<img src=".github/screenshots/en-preview.png" width="237" alt="Preview the first version with a 250 ml button and Undo">](.github/screenshots/en-preview.png) |
| **3. Edit in chat** | **4. Run** |
| [<img src=".github/screenshots/en-edit.png" width="237" alt="Ask for a 350 ml bottle button alongside the cup">](.github/screenshots/en-edit.png) | [<img src=".github/screenshots/en-run.png" width="237" alt="The updated app shows both sizes and a total of 1,300 ml">](.github/screenshots/en-run.png) |

One cup and three bottles add up to **1,300 ml**. Undo takes off the last drink, whichever size you chose. This one-hike counter starts at zero each time you open it.

## Take it beyond the browser

Choose **Open Source** to create and run apps on your phone. Choose **[Experimental](pocket-system/docs/DISTRIBUTION.md#android-oss-x-sideload)** to also package an app as a standalone APK. Friends can install it without installing Sepzok. You can keep both editions on one phone.

In the experimental edition, your app can use **on-device AI** for tasks such as offline speech recognition or text generation. First download a compatible engine and model on each device. The browser walkthrough above uses a connected model for creation.

You keep the source. Supported builds can export an editable app as a single `.sepzok.json` file.

<details>
<summary>Try three examples without an API key</summary>

### Try Voice Ledger

On the home screen, choose **Voice Ledger → Open my ledger**. You can type expenses without an API key or microphone.

1. Type **Coffee four dollars, lunch eleven dollars, bus two dollars** into the ledger.
2. Check the three entries. The total should be **$17.00**.
3. Change lunch from 11 to 10 dollars in the draft. Check that the total drops to **$16.00** before saving.

### More things to try

- **[Solve the ribbon puzzle](https://en.sepzok.com/community/start-en).** Cut three 165 cm pieces and two 50 cm pieces from two rolls. Each roll is 330 cm long. No joins, no cutting loss. Shorten each roll by just 1 cm. Why do you need a third roll?
- **[Play Tap Band](https://en.sepzok.com/promo/tap-band/play.html?lang=en).** Play four instruments in your browser or [watch the 22-second film](https://en.sepzok.com/projects.html?lang=en#tap-band).

</details>

## Try it without building

To run Sepzok locally, download `sepzok-web.zip` from [Releases](https://github.com/Sepzok/sepzok/releases/latest). The release includes SHA-256 checksums. Unzip it and run this command inside the extracted folder with Python 3. On Windows, use `py -3` in place of `python3`.

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory site
```

Open [http://127.0.0.1:4173/](http://127.0.0.1:4173/). Press Ctrl+C to stop the server. For a standalone example, open `counter.html` beside the `site` folder. It works without a server, network connection or model. [View the counter source](pocket-system/vendor/sepzok-samples/hello-official.sepzok.json).

### Try the object store without a model

In the downloaded build, choose **Discover → Create a sample notebook**. Write a note, attach a small text file and save. Reload the page and reopen the same notebook. A second notebook starts empty.

The downloaded build stores data in IndexedDB. Return with the same browser profile, host and port. The hosted site and your local copy have separate storage. Keep a backup of anything important.

[Records and attachments](pocket-system/docs/records.md) · [Notebook source](pocket-system/examples/notes.sepzok.json)

## Create an app with your own model

In Settings, enter an OpenAI-compatible endpoint that accepts browser requests, a model that supports tool calling and your API key. Try this prompt.

> Build a grocery checklist with quantities and prices. Show a running total for the items I’ve checked off.

Your provider receives your prompt and relevant app context and may charge for requests. Keep keys out of source code, Vite variables, screenshots and shared builds.

## Build from source

Use Git, Bash, Node.js 22 and npm on macOS, Linux or WSL. Clone once with symbolic links enabled. The repository includes the host, plugins and channels. The checks read the Git index, which GitHub’s source ZIP omits.

```sh
git clone https://github.com/Sepzok/sepzok.git
cd sepzok/pocket-system
npm ci
SEPZOK_PLUGIN_LOCK_VERIFY=1 npm run plugin:check
npm run test:records
npm run build:oss-x
npm run dev:oss-x
```

Open the local URL printed by Vite. File import, device permissions and sharing differ between the browser and [Android](pocket-system/README.md#android-debug-build). The community build does not include a hosted account, a hosted backend or production signing keys. For exports that require a provider ID, operators must set their own `VITE_AIGC_PROVIDER_CODE`.

## Explore the code

| Area | Start here |
| --- | --- |
| Studio | [Model tools, edits and previews](pocket-system/src/lib/agent/) |
| Runtime | [App sandbox and host bridges](pocket-system/src/lib/runtime/) · [Threat model](pocket-system/docs/THREAT_MODEL.md) |
| Android | [WebView host and native capabilities](pocket-system/apps/mobile-shell/) |
| Extensions | [Write a plugin](pocket-system/docs/PLUGIN_AUTHORING.md) · [API schema](pocket-system/packages/plugin-tools/schema/api.schema.json) · [Plugins](sepzok-plugins/plugins/) · [Channels](sepzok-channels/channels/) |
| Tests | [Run the checks](pocket-system/README.md#checks) |

## Participate

[Report a bug](https://github.com/Sepzok/sepzok/issues/new/choose) or [propose a feature](proposals/README.md). Pull requests are for written proposals. Report security issues [privately](SECURITY.md).

[Contributing](CONTRIBUTING.md) · [Governance](GOVERNANCE.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Changelog](CHANGELOG.md)

## License

The [MIT license](LICENSE) covers first-party code, including the [drawing tools](pocket-system/vendor/sepzok-draw/) and [sample apps](pocket-system/vendor/sepzok-samples/). The voxel engine is absent, though its integration code remains. Third-party components, including llama.cpp, stable-diffusion.cpp, npm packages and Android libraries, retain their own licenses.

[Third-party notices](THIRD_PARTY_NOTICES.txt) · [License details](pocket-system/LICENSES.md) · [Trademarks](TRADEMARK.md)
