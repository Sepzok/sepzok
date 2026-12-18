# Painterly still life: lay in form with Draw assets

Read this when the user wants oil, impasto, or realistic still life (apple, pear, bottle, color mass). Icons, tiles, and line art still use `draw-sprite-for-app`.

1. Confirm the user has authorized **Draw assets**. Settings must already have system AI (chat model). If not, ask them to connect it — do not switch to `level=paint` pasted generation, and do not switch to `call_capability`.
2. `sprite_build({ prompt })`: **do not pass `level=paint`**. Default `level=shape` + system AI enters Draw assets and lays in the whole form in one pass. `kind` defaults to icon; edge 256–512 suggested (hard cap 2048).
3. `prompt` must let Draw assets `paint_subject` lock the form in one go — one complete instruction:
   - `form`: apple uses `apple` (not `blob`), pear `pear`, bottle `bottle`, color mass `blob`
   - Local color `local` (e.g. red apple `#c23a2b`), about 70% of the canvas
   - When you can: `material` (apple `fruit`), `ground` (warm table if there is one, e.g. `#c9b48a`), `lightAngle` (225 = light from upper left; canvas Y down)
   - Example: “form apple, material fruit, local #c23a2b, table #c9b48a, light from upper left lightAngle 225, about 70% of the canvas”
   - Do not split into a pile of geometric circles, do not treat it as a landscape render, do not paste a photo
4. The tool returns a summary; the PNG is already staged. Do not paste base64 into the chat. For tweaks: `sprite_edit({ prompt })` with a named action. Highlight too large → “make the highlight a bit smaller”; values too flat → “darken the shadows”. Stem or leaf broken → “join the stem” / “leaf toward the stalk”; fruit too lopsided → “round the body a bit”. Do not say “tighten the edge” if the silhouette already fades (dirty outline); do not use “wet wash” as texture fill (washes out form). Do not redraw the whole fruit just to join a stem.
5. `install_generated_sprite({ name })` writes `assets/{name}.png` (body is a data URL).
6. `read_platform_example` id=`draw-sprite-load`, then `read_file` for the data URL onto Canvas / WebGL. Never relative `./assets/*.png`.
7. Collect feedback only after `check_preview` passes.
