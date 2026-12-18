/**
 * Curated AAA CC0 texture packs (Poly Haven).
 * Hand-picked by game genre — not alphabetical first-N.
 * Existing cc0-pbr / cc0-hdri ids are excluded to avoid clobbering the other kit.
 */
export const PBR_SIZES = { low: 256, medium: 512, high: 1024 }
export const HDRI_SIZES = {
  low: [1024, 512],
  medium: [2048, 1024],
  high: [4096, 2048],
}

/** Already in cc0-pbr — do not reuse as primaries. */
export const CORE_PBR_PH = new Set([
  'forest_ground_04',
  'dirt',
  'sand_01',
  'rock_wall',
  'brick_wall_02',
  'wood_floor',
  'metal_plate',
  'concrete_floor_02',
  'roof_07',
  'asphalt_02',
  'snow_02',
  'moss_01',
  'cobblestone_floor_01',
  'castle_brick_02_red',
  'bark_willow_02',
  'rusty_metal_02',
  'blue_floor_tiles_01',
])

export const PBR_PACKS = {
  nature: {
    title: 'Nature / survival PBR',
    kitId: 'cc0-pbr-nature',
    global: 'PocketWebGLCc0PbrNature',
    source: 'cc0PbrNature.js',
    workspacePath: 'lib/cc0PbrNature.js',
    genres: ['survival', 'open-world', 'hunting'],
    mats: [
      { id: 'leaves', ph: 'forest_leaves_03', alts: ['forest_leaves_04', 'forest_leaves_02'] },
      { id: 'forestfl', ph: 'forest_floor', alts: ['forrest_ground_01', 'forrest_ground_03'] },
      { id: 'gpath', ph: 'grass_path_3', alts: ['grass_path_2', 'leafy_grass'] },
      { id: 'mud', ph: 'brown_mud_03', alts: ['brown_mud_02', 'brown_mud'] },
      { id: 'gravel', ph: 'gravel_floor', alts: ['gravel', 'gravel_stones'] },
      { id: 'rface', ph: 'rock_face', alts: ['rock_face_03', 'rock_surface'] },
      { id: 'pine', ph: 'pine_bark', alts: ['knotted_pine_bark', 'bark_brown_01'] },
      { id: 'lgrass', ph: 'leafy_grass', alts: ['forest_ground_05', 'forest_ground_06'] },
      { id: 'cliff', ph: 'cliff_side', alts: ['quarry_wall', 'rock_boulder_dry'] },
      { id: 'mrock', ph: 'mossy_rock', alts: ['lichen_rock', 'rock_pitted_mossy'] },
    ],
  },
  urban: {
    title: 'Urban / modern PBR',
    kitId: 'cc0-pbr-urban',
    global: 'PocketWebGLCc0PbrUrban',
    source: 'cc0PbrUrban.js',
    workspacePath: 'lib/cc0PbrUrban.js',
    genres: ['modern', 'city', 'fps'],
    mats: [
      { id: 'asph3', ph: 'asphalt_03', alts: ['asphalt_01', 'asphalt_06'] },
      { id: 'bpave', ph: 'brick_pavement', alts: ['brick_pavement_02', 'brick_floor'] },
      { id: 'cwall', ph: 'concrete_wall_008', alts: ['concrete_wall_007', 'concrete_wall_006'] },
      { id: 'plaster', ph: 'plastered_wall', alts: ['grey_plaster', 'painted_plaster_wall'] },
      { id: 'rdamaged', ph: 'asphalt_04', alts: ['road_damaged', 'road_damaged_2'] },
      { id: 'cob4', ph: 'cobblestone_04', alts: ['cobblestone_03', 'cobblestone_05'] },
      { id: 'pbrick', ph: 'painted_brick', alts: ['painted_worn_brick', 'brick_4'] },
      { id: 'casph', ph: 'clean_asphalt', alts: ['asphalt_floor', 'asphalt_05'] },
      { id: 'cpave', ph: 'concrete_pavement_02', alts: ['herringbone_pavement_02', 'pavement_05'] },
      { id: 'wasph', ph: 'asphalt_06', alts: ['worn_asphalt', 'asphalt_07'] },
    ],
  },
  interior: {
    title: 'Interior / cozy PBR',
    kitId: 'cc0-pbr-interior',
    global: 'PocketWebGLCc0PbrInterior',
    source: 'cc0PbrInterior.js',
    workspacePath: 'lib/cc0PbrInterior.js',
    genres: ['cozy', 'detective', 'walking-sim'],
    mats: [
      { id: 'hparq', ph: 'herringbone_parquet', alts: ['diagonal_parquet', 'oak_wood_planks'] },
      { id: 'marble', ph: 'marble_01', alts: ['marble_tiles', 'marble_mosaic_tiles'] },
      { id: 'itiles', ph: 'interior_tiles', alts: ['floor_tiles_06', 'floor_tiles_08'] },
      { id: 'lred', ph: 'leather_red_02', alts: ['leather_red_03', 'fabric_leather_01'] },
      { id: 'fpat', ph: 'floral_jacquard', alts: ['fabric_pattern_07', 'quatrefoil_jacquard_fabric'] },
      { id: 'bleath', ph: 'brown_leather', alts: ['leather_white', 'fabric_leather_02'] },
      { id: 'lamfl', ph: 'laminate_floor', alts: ['laminate_floor_02', 'laminate_floor_03'] },
      { id: 'dcarp', ph: 'dirty_carpet', alts: ['terry_cloth', 'wool_boucle'] },
      { id: 'kwood', ph: 'kitchen_wood', alts: ['oak_wood_planks', 'lacquered_cherry_wood'] },
      { id: 'gtile', ph: 'granite_tile', alts: ['granite_tile_02', 'grey_tiles'] },
    ],
  },
  scifi: {
    title: 'Sci-fi / space PBR',
    kitId: 'cc0-pbr-scifi',
    global: 'PocketWebGLCc0PbrScifi',
    source: 'cc0PbrScifi.js',
    workspacePath: 'lib/cc0PbrScifi.js',
    genres: ['scifi', 'cyberpunk', 'space'],
    mats: [
      { id: 'mplate2', ph: 'metal_plate_02', alts: ['blue_metal_plate', 'rusty_metal_sheet'] },
      { id: 'bmetal', ph: 'blue_metal_plate', alts: ['painted_metal_shutter', 'box_profile_metal_sheet'] },
      { id: 'mgrate', ph: 'metal_grate_rusty', alts: ['rusty_metal_grid', 'rusty_metal_sheet'] },
      { id: 'fwall', ph: 'factory_wall', alts: ['concrete_panels', 'concrete_slab_wall'] },
      { id: 'ciron', ph: 'corrugated_iron', alts: ['corrugated_iron_02', 'box_profile_metal_sheet'] },
      { id: 'cside', ph: 'container_side', alts: ['rusty_metal_sheet', 'rusty_metal'] },
      { id: 'pshut', ph: 'painted_metal_shutter', alts: ['rusted_shutter', 'worn_shutter'] },
      { id: 'cpanel', ph: 'concrete_panels', alts: ['concrete_slab_wall', 'concrete_block_wall'] },
      { id: 'rtile', ph: 'rubber_tiles', alts: ['anti_skid_tiles', 'anti_slip_concrete'] },
      { id: 'moon', ph: 'moon_meteor_01', alts: ['moon_02', 'moon_03'] },
    ],
  },
  fantasy: {
    title: 'Fantasy / medieval PBR',
    kitId: 'cc0-pbr-fantasy',
    global: 'PocketWebGLCc0PbrFantasy',
    source: 'cc0PbrFantasy.js',
    workspacePath: 'lib/cc0PbrFantasy.js',
    genres: ['fantasy', 'medieval', 'souls', 'asian'],
    mats: [
      { id: 'cbrick', ph: 'castle_brick_01', alts: ['castle_brick_07', 'castle_brick_02_white'] },
      { id: 'mred', ph: 'medieval_red_brick', alts: ['medieval_blocks_03', 'large_red_bricks'] },
      { id: 'mwood', ph: 'medieval_wood', alts: ['dark_wooden_planks', 'moss_wood'] },
      { id: 'mbrick', ph: 'mossy_brick', alts: ['brick_moss_001', 'mossy_brick_floor'] },
      { id: 'cobf', ph: 'cobblestone_floor_04', alts: ['cobblestone_floor_03', 'cobblestone_floor_05'] },
      { id: 'mswall', ph: 'mossy_stone_wall', alts: ['old_stone_wall_02', 'plastered_stone_wall'] },
      { id: 'thatch', ph: 'thatch_roof_angled', alts: ['reed_roof_03', 'reed_roof_04'] },
      { id: 'monast', ph: 'monastery_stone_floor', alts: ['stone_floor', 'medieval_blocks_05'] },
      { id: 'cbricks', ph: 'church_bricks_02', alts: ['church_bricks_03', 'castle_wall_slates'] },
      { id: 'jstone', ph: 'japanese_stone_wall', alts: ['bamboo_wall', 'japanese_cedar_planks'] },
    ],
  },
  horror: {
    title: 'Horror / decay PBR',
    kitId: 'cc0-pbr-horror',
    global: 'PocketWebGLCc0PbrHorror',
    source: 'cc0PbrHorror.js',
    workspacePath: 'lib/cc0PbrHorror.js',
    genres: ['horror', 'survival-horror', 'post-apoc'],
    mats: [
      { id: 'rust3', ph: 'rusty_metal_03', alts: ['rusty_metal_04', 'rusty_metal_05'] },
      { id: 'dplast', ph: 'damaged_plaster', alts: ['blue_plaster_weathered', 'grey_plaster_03'] },
      { id: 'crackc', ph: 'cracked_concrete_wall', alts: ['hacked_concrete', 'concrete_wall_009'] },
      { id: 'dtiles', ph: 'dirty_tiles', alts: ['floor_tiles_02', 'dirty_concrete'] },
      { id: 'rshut', ph: 'rusted_shutter', alts: ['rusty_metal_shutter', 'worn_shutter'] },
      { id: 'burned', ph: 'burned_ground_01', alts: ['dry_decay_leaves', 'brown_mud_dry'] },
      { id: 'dconc', ph: 'dirty_concrete', alts: ['concrete_wall_009', 'hacked_concrete'] },
      { id: 'rpaint', ph: 'rusty_painted_metal', alts: ['green_metal_rust', 'rusty_metal_04'] },
      { id: 'bbrick', ph: 'broken_brick_wall', alts: ['castle_brick_broken_06', 'brick_wall_13'] },
      { id: 'mcob', ph: 'mossy_cobblestone', alts: ['grassy_cobblestone', 'cobblestone_floor_07'] },
    ],
  },
  arid: {
    title: 'Arid / arctic / coast PBR',
    kitId: 'cc0-pbr-arid',
    global: 'PocketWebGLCc0PbrArid',
    source: 'cc0PbrArid.js',
    workspacePath: 'lib/cc0PbrArid.js',
    genres: ['desert', 'western', 'arctic', 'coast'],
    mats: [
      { id: 'rsand', ph: 'red_sand', alts: ['sand_02', 'sand_03'] },
      { id: 'sblocks', ph: 'sandstone_blocks_04', alts: ['sandstone_blocks_05', 'sandstone_blocks_08'] },
      { id: 'crackg', ph: 'cracked_red_ground', alts: ['dry_ground_01', 'dry_mud_field_001'] },
      { id: 'drymud', ph: 'mud_cracked_dry_03', alts: ['mud_cracked_dry_riverbed_002', 'brown_mud_dry'] },
      { id: 'snow3', ph: 'snow_03', alts: ['snow_04', 'snow_floor'] },
      { id: 'snow1', ph: 'snow_01', alts: ['snow_05', 'snow_floor'] },
      { id: 'csand', ph: 'coast_sand_04', alts: ['coast_sand_03', 'damp_sand'] },
      { id: 'oldss', ph: 'old_sandstone_02', alts: ['sandstone_cracks', 'mossy_sandstone'] },
      { id: 'asnow', ph: 'snow_05', alts: ['snow_floor', 'asphalt_snow'] },
      { id: 'lsand', ph: 'large_sandstone_blocks', alts: ['large_sandstone_blocks_01', 'red_sandstone_wall'] },
    ],
  },
  industrial: {
    title: 'Industrial / racing PBR',
    kitId: 'cc0-pbr-industrial',
    global: 'PocketWebGLCc0PbrIndustrial',
    source: 'cc0PbrIndustrial.js',
    workspacePath: 'lib/cc0PbrIndustrial.js',
    genres: ['industrial', 'racing', 'warehouse'],
    mats: [
      { id: 'rustm', ph: 'rusty_metal', alts: ['rusty_metal_05', 'rusty_metal_sheet'] },
      { id: 'atrack', ph: 'asphalt_track', alts: ['asphalt_07', 'worn_asphalt'] },
      { id: 'pitlane', ph: 'asphalt_pit_lane', alts: ['asphalt_05', 'asphalt_floor'] },
      { id: 'fbrick', ph: 'factory_brick', alts: ['dark_brick_wall', 'brick_wall_10'] },
      { id: 'ciron2', ph: 'corrugated_iron_02', alts: ['corrugated_iron_03', 'worn_corrugated_iron'] },
      { id: 'rcoarse', ph: 'rust_coarse_01', alts: ['rusty_metal_04', 'green_metal_rust'] },
      { id: 'cwall7', ph: 'concrete_wall_007', alts: ['concrete_wall_006', 'concrete_wall_005'] },
      { id: 'wiron', ph: 'worn_corrugated_iron', alts: ['rusty_corrugated_iron', 'corrugated_iron_03'] },
      { id: 'bitumen', ph: 'tarred_gravel', alts: ['bitumen', 'asphalt_04'] },
      { id: 'hacked', ph: 'hacked_concrete', alts: ['concrete_layers', 'concrete_wall_004'] },
    ],
  },
}

/**
 * Extra HDRIs — disjoint from core cc0-hdri and the other session's expand list.
 */
export const HDRI_PACK = {
  title: 'World HDRI (genre skies)',
  kitId: 'cc0-hdri-world',
  global: 'PocketWebGLCc0HdriWorld',
  source: 'cc0HdriWorld.js',
  workspacePath: 'lib/cc0HdriWorld.js',
  skies: [
    { id: 'autumn', ph: 'autumn_forest_01', alts: ['autumn_forest_02', 'autumn_forest_03'], genre: 'nature' },
    { id: 'storm', ph: 'kloofendal_overcast', alts: ['quarry_cloudy', 'wasteland_clouds'], genre: 'nature' },
    { id: 'workshop', ph: 'abandoned_workshop', alts: ['abandoned_workshop_02', 'abandoned_garage'], genre: 'horror' },
    { id: 'hangar', ph: 'aircraft_workshop_01', alts: ['aviation_museum', 'auto_service'], genre: 'scifi' },
    { id: 'studio2', ph: 'art_studio', alts: ['artist_workshop', 'bathroom'], genre: 'interior' },
    { id: 'bamboo', ph: 'bamboo_tunnel', alts: ['arboretum'], genre: 'fantasy' },
    { id: 'vault', ph: 'bank_vault', alts: ['basement_boxing_ring'], genre: 'urban' },
    { id: 'coast', ph: 'beach_cloudy_bridge', alts: ['beach_parking'], genre: 'arid' },
    { id: 'farm', ph: 'belfast_farmhouse', alts: ['autumn_meadow', 'autumn_field'], genre: 'nature' },
    { id: 'church', ph: 'abandoned_church', alts: ['abandoned_hall_01'], genre: 'fantasy' },
    { id: 'meadow', ph: 'autumn_meadow', alts: ['autumn_park', 'autumn_crossing'], genre: 'nature' },
    { id: 'museum', ph: 'aviation_museum', alts: ['air_museum_playground'], genre: 'industrial' },
    { id: 'ring', ph: 'basement_boxing_ring', alts: ['abandoned_games_room_01'], genre: 'urban' },
    { id: 'bath', ph: 'bathroom', alts: ['abandoned_tiled_room'], genre: 'interior' },
    { id: 'parking', ph: 'abandoned_parking', alts: ['abandoned_construction'], genre: 'horror' },
    { id: 'fort', ph: 'amphitheatre_zanzibar_fort', alts: ['afrikaans_church_interior'], genre: 'fantasy' },
    { id: 'alps', ph: 'alps_field', alts: ['autumn_field', 'autumn_park'], genre: 'nature' },
    { id: 'spruit', ph: 'spruit_sunrise', alts: ['pink_sunrise', 'qwantani_noon'], genre: 'nature' },
    { id: 'garden', ph: 'chinese_garden', alts: ['arboretum', 'aloe_farm_shade_house'], genre: 'fantasy' },
    { id: 'street', ph: 'wide_street_01', alts: ['adams_place_bridge', 'afrikaans_church_exterior'], genre: 'urban' },
    { id: 'beach', ph: 'secluded_beach', alts: ['beach_parking', 'beach_cloudy_bridge'], genre: 'arid' },
    { id: 'cathedral', ph: 'small_cathedral', alts: ['abandoned_hall_01', 'abandoned_church'], genre: 'fantasy' },
    { id: 'bridge', ph: 'night_bridge', alts: ['adams_place_bridge', 'railway_bridge_02'], genre: 'urban' },
    { id: 'sunrise', ph: 'umhlanga_sunrise', alts: ['belvedere_sunrise', 'evening_road_01'], genre: 'nature' },
    { id: 'hills', ph: 'golden_gate_hills', alts: ['alps_field', 'autumn_crossing'], genre: 'nature' },
    { id: 'golf', ph: 'moonlit_golf', alts: ['moonless_golf', 'golf_course_sunrise'], genre: 'nature' },
    { id: 'loft', ph: 'photo_studio_loft_hall', alts: ['art_studio', 'artist_workshop'], genre: 'interior' },
    { id: 'pool', ph: 'indoor_pool', alts: ['bathroom', 'abandoned_tiled_room'], genre: 'interior' },
  ],
}

export function allPbrMats() {
  const rows = []
  for (const [packId, pack] of Object.entries(PBR_PACKS)) {
    for (const mat of pack.mats) {
      rows.push({ packId, ...mat })
    }
  }
  return rows
}

export function assertUniqueIds() {
  const ids = new Set()
  const phs = new Set()
  for (const row of allPbrMats()) {
    if (ids.has(row.id)) throw new Error(`duplicate mat id ${row.id}`)
    if (phs.has(row.ph)) throw new Error(`duplicate primary ph ${row.ph}`)
    if (CORE_PBR_PH.has(row.ph)) throw new Error(`primary overlaps core cc0-pbr: ${row.ph}`)
    ids.add(row.id)
    phs.add(row.ph)
  }
  const hid = new Set()
  for (const s of HDRI_PACK.skies) {
    if (hid.has(s.id)) throw new Error(`duplicate hdri id ${s.id}`)
    hid.add(s.id)
  }
}
