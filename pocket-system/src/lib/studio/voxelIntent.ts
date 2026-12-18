/** Strong voxel-world intent from natural language. Chip id `voxel-world` pins the same surface. */

const NEGATIVE =
  /方块下落|七种方块|tetris|webgl-game-loop|three\.js|Three\.js/i

const DIRECT =
  /方块世界|voxel world|sepzok-voxel|world\.pvox|voxel\.json/i

const SCENARIO = /宫殿|palace|据点|对抗|课本情景|课文情景|课堂情景/i

const WORLD_CUE = /方块世界|voxel|小岛|岛屿|世界舞台/i

export function looksLikeVoxelWorldIntent(text: string): boolean {
  const value = text.trim()
  if (!value) return false
  if (DIRECT.test(value)) return true
  if (NEGATIVE.test(value) && !DIRECT.test(value)) return false
  return SCENARIO.test(value) && WORLD_CUE.test(value)
}
