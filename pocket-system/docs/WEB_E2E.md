# Browser tests

From `pocket-system/`, run `npm ci` and `npm ci --prefix e2e`. Playwright lives in `e2e/`. Run all commands below from `pocket-system/`.

## Commands

| Command | What it runs |
| --- | --- |
| `npm run e2e:fast` | Headless. Every registered flow, in Chinese and English |
| `npm run e2e` | Same suite as `e2e:fast` |
| `npm run e2e:slow` | Headed Chrome, 350ms between steps, one flow at a time |
| `npm run e2e:iter -- --only <flow>` | One flow, headless, default locale `zh-CN` |

The runner uses `http://127.0.0.1:5173`. When nothing is listening there, it starts `npm run dev:local`. Set `POCKET_E2E_ORIGIN` to an absolute `http` or `https` URL to use a different origin.

Fast runs more than one flow at a time. Set `POCKET_E2E_JOBS=1` to run them one by one. Slow runs accept one job only.

## Parked overlay lab (DEV only)

The mascot overlay that shows a parked question can be previewed without running a real creation. The dev server reads `?pocket-parked-overlay=<id>`:

- `edge` shows the 正在提问 state for the app named Quick Key Finder, parked at the lower right.
- `?pocket-parked-overlay=multi` shows three background tasks sharing one mascot.
- `?pocket-parked-overlay=continues` shows two asks, one bubble at a time, with continue and dismiss buttons.

An already open page can call `window.__sepzokHostProbe.parkedOverlay()`. Installed builds ignore the parameter and nothing is written to the app library. To add a scene, add an id to `PARKED_OVERLAY_REPLAY_IDS` and implement it in `src/lib/studio/parkedOverlayReplay.ts`. The browser flow for this lab is `parked-overlay-continues`: `node e2e/run.mjs --mode fast --only parked-overlay-continues`.

## Locales

The product locales are `zh-CN` and `en`. `e2e:fast` runs each flow in both. `e2e:iter` defaults to `zh-CN`; pass `--locale en` for English.

## Install

```bash
npm ci
npm ci --prefix e2e
npx playwright install chromium
npm run e2e:fast
```

`npm ci` installs the packages. Playwright's browser download is a separate step.
