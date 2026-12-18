# On-device LLM model packs

Parallel **downloadable packs** for Android (arm64 + llama.cpp), including Needle 2 (Cactus). Settings → AI → 设备内模型 lists families side by side. Native engines (`libzaoget_llm.so`, `libzaoget_needle.so`) are **not** in the APK; they download from hosting like the image engine.

## Families (catalog)

| Family | Models in catalog | Inference today |
|--------|-------------------|-----------------|
| Qwen 3.5 | `qwen35-08b`, `qwen35-2b`, `qwen35-4b`, `qwen35-9b` | **Download** LLM + mmproj; **text + screenshots** via llama.cpp mtmd. 4B / 9B are Studio-eligible (ModelScope only, no Sepzok host). |
| 动作模型 | `needle2` | **Download** `needle2.cact` (~14MB) + `libzaoget_needle.so` (~14MB archive). Tool calling only. Does not unload the chat SLM. |
| Gemma 3n 识图 | `gemma3n-e2b-vl` | Reserved in `plugins/ondevice-model-gemma3n-vl/models.json`. The generator publishes the id. A downloadable catalog row appears when that file lists pack files. |
| 测试用小模型 | `smollm-135m` | **Download** text-only SmolLM2 135M (~100MB). For the SLM bridge / brand character on low-RAM devices. Quality is not a goal. |
| MiniCPM5 | `minicpm5-2b` | **Download** text-only MiniCPM5 2B Q4 (~1.5GB, ModelScope only). Needs the chat engine vocab patch (`minicpm5` pre-tokenizer on llama.cpp `b9222`). Studio-eligible for **做应用** via `official.minicpm2b` (XML tools + fenced three-file salvage). Not a Qwen 单页 pack. |

Qwen 2.5 / Qwen 3 / Qwen3-VL catalog entries were removed — use Qwen 3.5 packs instead.

## Adding a pack

1. Pick ModelScope repo (HTTPS, cookie-less `resolve/master` URL on allowlist).
2. Run `bash scripts/compute-ondevice-model-sha256.sh '<url>'` for **each** file (VL needs llm + mmproj).
3. Add the variant to that family's `plugins/ondevice-model-*/models.json` (family id, title key, hint key, and order live in the same file), then run `node packages/plugin-tools/generate-ondevice-models.mjs`. The SPA catalog, Android manifest, family list, and model id constants are generated from that file.
4. Add i18n keys under `settings.ondevice.model.*` and `settings.ondevice.family.*`.
5. Optional Sepzok host copies: `bash scripts/download-ondevice-models.sh` then `bash scripts/upload-ondevice-models.sh`. Needle weights: `bash scripts/fetch-needle2-cact.sh` (writes into the sibling service repo, not the APK). Skip hosting for ModelScope-only packs (`skipPocketHost`).
6. `npm run test -- src/lib/llm/ondevice/catalog.test.ts`

## Vision / multimodal

- **Qwen 3.5**: natively multimodal (`qwen35` arch). `zaoget_llm.so` links llama.cpp `mtmd` + mmproj. Chat messages may include OpenAI `image_url` data URLs (max 2).
- **Google Gemma 3n**: planned catalog row; same mtmd path, `gemma3_turn` prompt.

## Native pin

- Chat engine (`libzaoget_llm.so`, llama.cpp tag **`b9222`**, NDK 27.2, arm64) is a **runtime download** (`llm-engine-ondevice` → `/llm-packs/`). Gradle **excludes** it from every flavor. A clean clone does not have the `.so`. `vendor-llamacpp.sh` applies `scripts/patches/llama-b9222-minicpm5-vocab.patch` (upstream PR `#23384`) so MiniCPM5 GGUF can load; do not rewrite the model `tokenizer.ggml.pre` field.
- Desktop Node host downloads official GitHub **`b9354`** archives (`llama-b9354-bin-*.tar.gz`) and runs `llama-completion` (not `llama-cli`; that binary is interactive after this tag). Extracted engines write `.installed` with `b9354`; a leftover `b9222` `llama-cli` does not count as installed.
- Rebuild the `.so` only when the tag, JNI, vocab patch, or NDK/CPU flags change: `./scripts/build-zaoget-llm-prebuilt.sh` (needs `vendor/llama.cpp` — run `scripts/vendor-llamacpp.sh` first if missing). Wipe `apps/mobile-shell/android/app/.cxx/zaoget-llm-prebuilt` before rebuild so vocab objects are not stale. Then `bash scripts/pack-zaoget-llm-engine.sh` and `bash scripts/upload-llm-packs-hosting.sh`. Pin sha256/bytes in `src/lib/llm/ondevice/engine.ts` and `LlmEngineManifest.kt`.
- `POCKET_LLM_FROM_SOURCE=1` only rebuilds the `.so` locally for packing. Missing prebuilt does **not** fail the APK build.
- Needle 2 is a **second engine**: download `libzaoget_needle.so` (`needle-engine-ondevice`) plus `needle2.cact` from `/ondevice-models/needle2/`. Loading it must not unload the chat SLM. Rebuild so: `./scripts/build-zaoget-needle-prebuilt.sh`, then `pack-zaoget-needle-engine.sh`. Refresh weights: `./scripts/fetch-needle2-cact.sh` (into the sibling service repo). `libneedle.a` stays in `vendor/needle-android/` (gitignored).

## Google / other options (considered)

| Model | Size (quant) | Multimodal | Sepzok fit |
|-------|--------------|------------|------------|
| Qwen3.5-0.8B | ~0.5GB + ~0.2GB mmproj | Yes | In catalog |
| Qwen3.5-2B | ~1.2GB + ~0.6GB mmproj | Yes | In catalog |
| Qwen3.5-4B | ~2.7GB + ~0.6GB mmproj | Yes | In catalog; Studio text slot; ModelScope only |
| Qwen3.5-9B | ~5.7GB + ~0.9GB mmproj | Yes | In catalog; Studio text slot; ModelScope only |
| SmolLM2-135M Instruct Q4 | ~100MB | No | Test SLM for low-RAM / emulator |
| Gemma 3n E2B | ~2GB + mmproj | Yes (image; audio later) | Planned after mtmd |

Qwen 4B / 9B (`qwen35-4b` / `qwen35-9b`) stay Studio-eligible for light apps. MiniCPM5 2B is also Studio-eligible via `official.suite` (XML tools; the host also takes fenced `index.html` / `styles.css` / `main.js`). `official.standalone` stays the standalone-HTML pack. Smaller Qwen packs stay on `pocket-slm` short chat. Full Studio keeps official / BYOK. Screenshot → Agent: on-device vision if the bound pack has mmproj; otherwise **随造官方**.

2B 要点提炼与其它短任务对照见 [`docs/ONDEVICE_2B.md`](ONDEVICE_2B.md)。LoRA / RAG 何时用、现网对得上哪些入口，见 [`docs/ONDEVICE_LORA_RAG.md`](ONDEVICE_LORA_RAG.md)（规划，未实现）。官方卡 Agent 分（TAU2 / BFCL-V4）：4B 约 80 / 50，2B 约 49 / 44，0.8B 约 12 / 25。`qwen3_coder` 开源可参考，见同文「网上公开经验」。
