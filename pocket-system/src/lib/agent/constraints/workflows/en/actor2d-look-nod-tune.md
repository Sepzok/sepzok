# 2D actor: make look-at and nod feel natural

When the user wants “look this way / nod more naturally”, or preview shows the whole layer sliding, a flying chin, or sticker feel: `read_platform_example` id=`actor2d-look-nod` first, then change as below — do not paint fake forehead/neck weights.

## Mesh

1. Head is already its own layer (template `head` is cropped) → default **4×4**, all weights on `head`.
2. Do not hand-paint “forehead to head, neck to body”. The head image has no neck; painting it will not show layered features.
3. Deform only applies to layers with `mesh` on. Call `ensureLookAndNod` first (or Make → Face → add it); it adds a `face` four-corner deformer.

## Four corners (point order TL, TR, BL, BR; v=0 forehead, v=1 chin)

Keep the bottom edge (chin/collar) near identity `[0,1]`–`[1,1]`; move the top edge more toward the look direction. Nod is forehead pressing down; the bottom edge barely moves.

Accepted seed (same set as template “anime girl · breath” and workshop “add”):

- `lookX(-1)`: `[-0.02,0.03]` `[0.78,0.05]` `[0,1]` `[1,1]`
- `lookX(+1)`: `[0.22,0.05]` `[1.02,0.03]` `[0,1]` `[1,1]`
- `lookY(-1)` look down: `[0.04,0.16]` `[0.96,0.16]` `[0,1]` `[1,1]`
- `lookY(+1)` look up: `[0.02,-0.10]` `[0.98,-0.10]` `[0,1]` `[1,1]`
- `nod`: `[0.05,0.18]` `[0.95,0.18]` `[0.01,1.02]` `[0.99,1.02]`

Bone translation must stay small: `AngleX` `head.x` scale ≤ `0.18`, `AngleY` `head.y` scale ≤ `0.12`, or leave empty. Larger values stack with deform into a double slide. A tap only drives parameter `nod` (about 0.8s: `[0,0] → [0.22,1] → [0.8,0]`) — do not also key a `head.y` translation.

## How to accept

Stop idle, then look left / right / up / down, and nod.

- Pass: bottom edge steady, forehead travels; nod is a bow, not a hop.
- Fail: whole layer slides, chin flies, sticker feel → pull the bottom edge back to identity, then reduce bone translation.

Only a self-imported full sheet (head and neck on one layer) needs mesh re-weights. Do not change weights on the template head layer.
