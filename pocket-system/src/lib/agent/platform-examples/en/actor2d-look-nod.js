/**
 * Sepzok platform example: 2D actor look / nod warp
 * Source of truth for Agent tool read_platform_example id=actor2d-look-nod
 *
 * Tune look-follow and nod so the face squishes; the whole layer must not slide.
 * Grid: default 4×4, all weights on `head` (cropped head layer — do not invent forehead/neck weights).
 * Corners: TL, TR, BL, BR; v=0 forehead, v=1 chin. Keep look BL/BR at [0,1]/[1,1].
 * Bind: AngleX/Y bone translation ≤0.18 / ≤0.12 or empty. Tap drives only param `nod` (~0.8s).
 * Accept: chin stays, forehead walks toward the look; nod is a bow, not a hop.
 * Fail: whole layer slides / chin flies / sticker.
 */
function seedLookX(sign) {
  if (sign < 0) return [[-0.02, 0.03], [0.78, 0.05], [0, 1], [1, 1]]
  return [[0.22, 0.05], [1.02, 0.03], [0, 1], [1, 1]]
}

function seedLookY(sign) {
  if (sign < 0) return [[0.04, 0.16], [0.96, 0.16], [0, 1], [1, 1]]
  return [[0.02, -0.1], [0.98, -0.1], [0, 1], [1, 1]]
}

function seedNod() {
  return [[0.05, 0.18], [0.95, 0.18], [0.01, 1.02], [0.99, 1.02]]
}

function applyLookNodSeeds(studioState) {
  if (typeof PocketActor2DParamEdit === 'undefined') {
    throw new Error('Missing PocketActor2DParamEdit')
  }
  return PocketActor2DParamEdit.ensureLookAndNod(studioState, { look: true, nod: true })
}

void seedLookX
void seedLookY
void seedNod
void applyLookNodSeeds
