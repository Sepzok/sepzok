# Remix templates

See [轻应用模板打磨指南](TEMPLATE_DESIGN.md) for choosing a use case, designing a distinctive first interaction, and checking phone layouts and editable replays.

The channel registrar supplies the empty home and Discover catalog. The channel guard includes international and open creation profiles. Players have no Studio.

The four promo recordings retain their original upstream checks. The other twenty apps are directly authored local Studio instructions with editable HTML, CSS, JavaScript and UI tests. They have no provider transcript or provider usage. Add the localized brief and checklist in `web/collection.ts`, implement the page in a domain module, and add a core task in `test/browser.mjs`. Keep theme settings at the top of styles.css, product logic below the named section in main.js and storage keys stable.

For acceptance, set REMIX_EXPORT_DIR to an empty task directory and run the host's promoEndToEnd.test.ts using its TS resolver. Run `node plugins/remix-templates/test/browser.mjs` with the same directory and Playwright with Chrome available. Use --shots only when refreshing preview images. The browser test runs exported apps offline with sample data, checks a one-file change and reopens them. Keep both locales in sync.

Capture standalone phone templates at 360 × 780 without resizing. Keep their slugs in `phonePreviews` in `web/collection.ts` so Home and Discover reserve the right space before loading the image.

For apps in `web/apps/`, pair the page with `test/apps/<slug>.mjs`. Its `exercise` runs the core interaction before the preview is captured. Use `reopened` for persistence checks, and `remix` for a small behavior change to the exported `app['main.js']` followed by a reload and verification. Changes to that object affect the test page only.

To work on one such app, pass `--only=studio-draw` (replace draw with the exact slug) to the browser test. Add `--shots` to update just that pair of images after both languages pass. With no filter the suite still requires all 48 exported apps.

## Template icons

### What people can choose

The default is **Icons + Show names**. Change either option in **Settings → Personalization → Template icons** (设置 → 个性化 → 模板图标). Home and Discover share the choice on this device. Switching styles preserves the name preference.

| Style | Artwork | When it works well |
| --- | --- | --- |
| Icons / 图形 | One recognizable object per template | With names, for browsing unfamiliar templates |
| Mixed / 混合 | Selected wordmarks alongside graphic icons | When a short name distinguishes similar tasks |
| Text / 字标 | The localized name or a familiar short form inside each icon | When people recognize a template by name |
| Small text / 小字 | The same illustration with smaller lettering | With names hidden, for a lighter grid of familiar templates |

All four styles work with either label setting. Keep the full localized name in the button’s accessible name and preview even when the label is hidden.

### How to draw a template

- Start with the object that explains the main action. Use the focus timer’s dial, a glass of water, a book with a bookmark or a pair of overlapping cards. Pick a bright launcher color that echoes the app’s screen. Check the silhouette against neighboring icons at phone size.
- Choose strokes, a filled shape or a translucent detail to suit the object. Keep one clear focal point and leave the lower right clear for the template badge. The launcher draws the background and badge.
- Compose Chinese and English separately. Fit a short, meaningful name to the object, such as **喝水 / Hydrate** above the waterline. Keep the object and palette consistent across styles. For Mixed, select a wordmark when it adds a useful distinction in both languages.
- For Small text, keep the illustration at full size and reduce just the lettering around its center. The current starting sizes are 54–60% of the standard lettering in Chinese and 56–62% in English. Allow extra room for short lines on narrow cards or calendars. Tune proportions, spacing and line weight in the artwork.

### Artwork files and verification

Save the single-ink SVG in `web/icons/` under the replay ID. The order in [iconDesigns.ts](web/iconDesigns.ts) determines artwork slots independently of gallery order. Set the last field to `true` to use the wordmark in Mixed. Keep the drawing for each slot in [wordmarks.js](artwork/wordmarks.js). Each language has one transparent sheet with 8 columns. The first three rows contain the wordmarks and the last three contain their smaller-text variants.

Normal builds use the checked-in WebP files. To redraw the sheets, run the following from the paired host checkout on macOS with the design fonts, Chrome, the host E2E dependencies and cwebp installed. Check both languages at phone scale before committing the resulting artwork.

```sh
node --import ./scripts/register-ts-resolve.mjs --experimental-strip-types plugins/remix-templates/artwork/render.mjs
```

Check both languages at 320 × 568, 360 × 800 and 390 × 844. With previews closed, all 24 templates should fit on the empty Home screen with names visible. Check the same grid with names hidden. In both Home and Discover, open a bottom-row template, confirm that its icon and Make button remain reachable, then tap the icon again to close the preview.
