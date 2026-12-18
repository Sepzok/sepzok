# 开源许可 · Open-source licenses

This file lists the direct open-source dependencies that ship with the Sepzok app. Each table below names the package, what it is used for, its license, and a project page. Build tools, test libraries, and transitive dependencies are omitted. First-party packages under `vendor/` are covered by the MIT license at the repository root. CC0 assets are listed in [CREDITS.md](CREDITS.md).

随造安装包会带上的直接开源依赖。设置 → **开源许可** 是面向用户的同一份名单。目录源码：`src/lib/credits/openSourceLicenses.ts`。

未列入：构建工具、测试库、间接依赖。第一方 `vendor/sepzok-draw`、`vendor/sepzok-samples` 由根目录 MIT `LICENSE` 覆盖。方块世界引擎不在本仓。

Poly Haven 的 CC0 素材在设置 → **致谢** 中列出。源码中的素材子集附有来源说明，运行时另有按需下载的素材包。

本机语音：库是 Apache-2.0（sherpa-onnx）；模型权重另有许可，运行时下载。网页胶水见文末 Web speech glue。

本机出图：库是 MIT（stable-diffusion.cpp）；模型权重另有许可，运行时下载。

## 网页运行时

| 软件 | 用途 | 许可 | 项目页 |
| --- | --- | --- | --- |
| @dimforge/rapier2d-compat | 2D 物理 | [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) | https://github.com/dimforge/rapier |
| @dimforge/rapier3d-compat | 3D 物理 | [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) | https://github.com/dimforge/rapier |
| @react-three/drei | Studio 三维辅助 | [MIT](https://opensource.org/license/mit) | https://github.com/pmndrs/drei |
| @react-three/fiber | Studio 三维渲染 | [MIT](https://opensource.org/license/mit) | https://github.com/pmndrs/react-three-fiber |
| @supabase/supabase-js | 线上数据 | [MIT](https://opensource.org/license/mit) | https://github.com/supabase/supabase-js |
| acorn | 轻应用脚本解析 | [MIT](https://opensource.org/license/mit) | https://github.com/acornjs/acorn |
| fflate | 压缩与解包 | [MIT](https://opensource.org/license/mit) | https://github.com/101arrowz/fflate |
| idb | 本机存储 | [ISC](https://opensource.org/license/isc) | https://github.com/jakearchibald/idb |
| jsqr | 宿主实时扫码 | [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) | https://github.com/cozmo/jsQR |
| lucide-react | 界面图标 | [ISC](https://opensource.org/license/isc) | https://lucide.dev |
| react | 界面 | [MIT](https://opensource.org/license/mit) | https://react.dev/ |
| react-dom | 界面 | [MIT](https://opensource.org/license/mit) | https://react.dev/ |
| react-markdown | 渲染 Markdown 内容 | [MIT](https://opensource.org/license/mit) | https://github.com/remarkjs/react-markdown |
| rehype-sanitize | 过滤不安全的 HTML 内容 | [MIT](https://opensource.org/license/mit) | https://github.com/rehypejs/rehype-sanitize |
| remark-gfm | Markdown 表格和任务列表 | [MIT](https://opensource.org/license/mit) | https://github.com/remarkjs/remark-gfm |
| seek-bzip | 压缩包随机读 | [MIT](https://opensource.org/license/mit) | https://github.com/cscott/seek-bzip |
| three | Studio 三维 | [MIT](https://opensource.org/license/mit) | https://threejs.org/ |
| three-bvh-csg | 三维布尔运算 | [MIT](https://opensource.org/license/mit) | https://github.com/gkjohnson/three-bvh-csg |
| three-mesh-bvh | 三维加速结构 | [MIT](https://opensource.org/license/mit) | https://github.com/gkjohnson/three-mesh-bvh |
| uqr | 生成二维码 | [MIT](https://opensource.org/license/mit) | https://github.com/unjs/uqr |
| zustand | 界面状态 | [MIT](https://opensource.org/license/mit) | https://github.com/pmndrs/zustand |

## 本机引擎

| 软件 | 用途 | 许可 | 项目页 |
| --- | --- | --- | --- |
| llama.cpp | 本机大模型推理 | [MIT](https://opensource.org/license/mit) | https://github.com/ggml-org/llama.cpp |
| stable-diffusion.cpp | 本机出图推理（库是 MIT；模型权重另有许可，运行时下载） | [MIT](https://opensource.org/license/mit) | https://github.com/leejet/stable-diffusion.cpp |

全文：`vendor/llama.cpp/LICENSE`、`vendor/stable-diffusion.cpp` 上游许可。

## 安装版 Android

| 软件 | 用途 | 许可 | 项目页 |
| --- | --- | --- | --- |
| sherpa-onnx | 本机语音识别与朗读 | [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) | https://github.com/k2-fsa/sherpa-onnx |
| ONNX Runtime | 本机识字与识别推理 | [MIT](https://opensource.org/license/mit) | https://github.com/microsoft/onnxruntime |
| RapidOCR | 本机识字模型 | [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) | https://github.com/RapidAI/RapidOCR |
| YuNet | 本机找脸模型 | [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) | https://github.com/opencv/opencv_zoo |
| NanoDet | 本机物体检测模型 | [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) | https://github.com/opencv/opencv_zoo |
| CosyVoice3 | 本机情感朗读（可选包） | [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) | https://github.com/FunAudioLLM/CosyVoice |
| CosyVoice3-MNN | 本机情感朗读运行库 | [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) | https://github.com/Nian27/CosyVoice3-MNN |
| MNN | CosyVoice3 本机推理 | [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) | https://github.com/alibaba/MNN |
| Laya (receptron / Convai System-1) | 本机决策模型与组包 | [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) | https://github.com/receptron/laya |
| DJL HuggingFace Tokenizers | 本机决策分词 | [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) | https://github.com/deepjavalibrary/djl |
| AndroidX | 安装版系统组件 | [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) | https://developer.android.com/jetpack/androidx |
| OkHttp | 安装版网络请求 | [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) | https://square.github.io/okhttp/ |
| Apache Commons Compress | 安装版解压 | [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) | https://commons.apache.org/proper/commons-compress/ |
| apksig | 安装包签名校验 | [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) | https://android.googlesource.com/platform/tools/apksig |

## Web speech glue (`public/sherpa-onnx/`)

`sherpa-onnx-asr.js`, `sherpa-onnx-tts.js`, `sherpa-onnx-wave.js`, and `sherpa-onnx-wasm-nodejs.js` are upstream glue from [k2-fsa/sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx), Apache-2.0. `scripts/fetch-sherpa-wasm.mjs` copies them from the npm package `sherpa-onnx` at the version named in that script. The copied files do not contain a copyright holder line. The license text is `public/sherpa-onnx/LICENSE-APACHE-2.0`. Provenance is `public/sherpa-onnx/NOTICE`.

`sepzok-speech-worker.js` and `zaoget-speech-worker.js` are first-party workers under the MIT license at the repository root.

The Android table row for sherpa-onnx is the same upstream project. Its archive pin is separate from the JavaScript glue version.

## Source assets and generated files

The repository license covers first-party work. Retain the original notices for
third-party code and data. The
[Poly Haven](third_party/polyhaven-cc0/NOTICE) and
[Poly Haven world](third_party/polyhaven-cc0-world/NOTICE) inventories describe
the CC0 asset subsets in this checkout. They do not license the providers' websites.

### Offline keyboard dictionary

The composition input plugin packages the source revisions, SHA-256 values,
three MIT notices and the Unicode data license in
`plugins/composition-input/android/src/main/assets/licenses/ime-pinyin.txt`.
Keep this file with the generated dictionary. Character readings come from
pinyin-data, phrase readings from the regular phrase-pinyin-data list, and only
word frequencies from jieba.

To reproduce the dictionary with Node.js 22.23.5, run from the host checkout
with the matching plugin checkout mounted. This replaces the generated gzip
after checking all three inputs.

```sh
set -eu
inputs=$(mktemp -d)
curl -fsSL https://raw.githubusercontent.com/mozillazg/pinyin-data/923b108dc5d45dee061324c011b478fb649f8b73/pinyin.txt -o "$inputs/pinyin.txt"
curl -fsSL https://raw.githubusercontent.com/mozillazg/phrase-pinyin-data/cee0ed6e6e4898580cafd2bd5e3723e20b214aa0/pinyin.txt -o "$inputs/phrase.txt"
curl -fsSL https://raw.githubusercontent.com/fxsjy/jieba/67fa2e36e72f69d9134b8a1037b83fbb070b9775/jieba/dict.txt -o "$inputs/dict.txt"
IME_PINYIN_SRC="$inputs" node scripts/generate-ime-pinyin-lexicon.mjs
gzip -dc plugins/composition-input/android/src/main/res/raw/ime_pinyin.gz | shasum -a 256
```

Expected uncompressed SHA-256 (compression libraries can vary):
`6fe74abf26eaca0d49c969757ec70bf70027b51ff383808db76eb7df239aef3e`.
