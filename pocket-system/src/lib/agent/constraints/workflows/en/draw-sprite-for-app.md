# Custom icons / textures: Draw assets first, then install into the light app

1. Confirm the user has authorized **Draw assets** (once in Settings or the Studio “Draw assets” menu). Without it, `sprite_build` fails honestly — ask them to authorize; do not switch to `call_capability`.
2. `sprite_build({ prompt, level, kind })`: default `level=shape` (geometry + short prompts). `level=paint` needs an image-generation model in Settings — do not fall back to shape. `kind` defaults to icon; default edge 128, hard cap 2048. Sheets use `kind=sheet`; character layers use `kind=actor-parts`.
3. The tool returns a summary; the PNG is already staged. Do not paste base64 into the chat. To change the shape: `sprite_edit({ prompt })`.
4. `install_generated_sprite({ name })` writes `assets/{name}.png` (body is a data URL).
5. `read_platform_example` id=`draw-sprite-load` (single), `draw-sheet-load` (sheet), `draw-actor-parts` (layers). Then `read_file` for the data URL onto Canvas / WebGL. Never relative `./assets/*.png`.
6. Oil, impasto, realistic still life (apple, pear, bottle) use `draw-painterly-subject` — do not use this page’s `level=paint`.
7. Collect feedback only after `check_preview` passes.
