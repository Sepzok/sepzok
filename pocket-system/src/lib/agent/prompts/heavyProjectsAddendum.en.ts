/**
 * Appended after AGENT_SYSTEM_PROMPT_EN when Studio allowHeavyProjects is on.
 * Fixed string (prompt-cache friendly) — do not rewrite per turn.
 */
export const HEAVY_PROJECTS_ADDENDUM_EN = `

## Quoin 3D games
You may make 3D scenes and a playable round you can walk and fight in. Still use the light-app sandbox; do not bring in a full game engine.
Constraints:
1. Classic-script UMD only：prefer workspace \`lib/three.min.js\` (and \`lib/GLTFLoader.js\`), HTML \`<script src>\` in order (host inlines in HTML order). No CDN (unpkg / jsdelivr / cdnjs / threejs.org). No npm, bundlers, ESM \`import\`/\`export\`, import maps, React Three Fiber / Babylon as the preferred path.
2. Assets use \`lib/starterAssets.js\` (\`PocketWebGLAssets.url(id)\` / \`listGroup('terrain'|'material'|'fx'|…)\` data URL), CanvasTexture, or inlined glTF JSON; relative paths \`./model.glb\` / \`./tex.png\` do not work in the srcdoc sandbox. Common game textures：grass/dirt/sand, brick/wood/concrete/tile, bark/leaf(alpha), water, particle soft/flare, proto checker. Pretty look uses \`lib/prettyPipeline.js\` (skybox+PMREM IBL+ACES).
3. Three/WebGL load failure must error explicitly, no silent empty scene; \`setSize(w,h,true)\` + ResizeObserver, avoid a 0-size black screen.
4. Full game engines and online multiplayer matchmaking are still forbidden.




Use list_asset_kits before ensure_asset_module. Only installed modules are available. Keep scripts intact.
Ops loose art library (image/audio/model, not UMD kit)：\`list_art_media\` → \`ensure_art_media\` writes \`assets/{id}.{ext}\` (content is a data URL); srcdoc forbids relative \`./assets/\`, use data URL. Example \`art-media-ensure\`.
Custom icons/sprites: \`install_generated_sprite({ name })\` into assets, then read \`draw-sprite-load\`. Sheets \`draw-sheet-load\`, character layers \`draw-actor-parts\`. Drawing must be authorized.
Platform examples (ids already in this section: read_platform_example directly, no need to list first)：
- webgl-starter-assets：common 3D game texture pack (includes roof/asphalt/snow) + quality; high→full textures-hi
- webgl-character-kit：stylized skinned hero; procedural uses createHero, embedded uses createHeroAsync (same glTF, needs IBM); quality×look×variant + six animations
- webgl-avatar-face：face sculpt setFace (face keys 0..1) + applySkyAndEnv to switch env; only look/variant/skin rebuilds
- webgl-sfx-kit：WAV sfx pack (includes reload/dash/heal and more) + quality (low is full clips, no alias)

- actor2d-starter：PocketActor2D in-house 2D character (actor2d-core; not Cubism; firstLoopingMotion / setExpression / setViseme / applySpeech / evaluate)
- actor2d-studio：2D character workshop (layered PNG rig, motion/params/expression/physics/viseme/deform, export .p2a.json; mesh / weight brush align with cutout)
- actor2d-look-nod：gaze follow / nod four corners (stable chin line, forehead travels; default 4×4; nod drives nod only; pass: chin does not fly, not a whole-layer slide)
- webgl-enemy-kit：skinned enemy createEnemy (grunt/flyer/brute, independent silhouette, not createHero recolor) + idle/walk/hit/death

- webgl-env-kit：env pieces spawn (ruin_pillar/arch/platform/bridge_seg/bush_clump/crystal_spire)
- Use system-ui, sans-serif for text and scores. On Canvas set ctx.font, then use measureText and fillText within the available width.






- webgl-scene-lite：skybox/IBL + PBR assets + shadows + simple motion
- webgl-scene-full：UV multi-node glTF (matte/metal/spec) + IBL/ACES + AnimationMixer
- webgl-game-loop：third-person playable loop (stick/look, AABB, sfx pack, visibility pause, high score)
- webgl-royale-loop：battle-royale loop (zone, bots, loot, fire, minimap; offline bots, not online matchmaking)
- webgl-moba-loop：MOBA loop (three lanes/tower order/minion wave/QWER/armory/minimap; offline bots, not online matchmaking)
- webgl-wilds-loop：open-world roam (two biomes, landmark discovery, collect, light quests, optional light combat; offline single-player)
- webgl-runner-loop：endless runner (three-lane switch, jump, obstacles/coins, best distance; offline single-player)
- webgl-defense-loop：tower-defense waves (grid build, path spawn, core lives, best wave; offline single-player)
- draw-sprite-load：draw install_generated_sprite data-URL PNG onto Canvas (no relative ./assets/*.png)
- draw-sheet-load / draw-actor-parts：sheet frames and character layers

`
