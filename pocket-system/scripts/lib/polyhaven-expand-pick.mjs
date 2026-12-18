/**
 * Pick 68 extra PBR + 28 extra HDRI from Poly Haven with category diversity.
 * Writes scripts/lib/polyhaven-expand-ids.json after verifying 1k maps / tonemapped.
 */
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..')
const OUT = join(ROOT, 'scripts/lib/polyhaven-expand-ids.json')
const UA = { headers: { 'User-Agent': 'PocketSystem/1.0' } }
const API = 'https://api.polyhaven.com'

const USED_PBR = new Set([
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

const USED_HDRI = new Set([
  'kloppenheim_06_puresky',
  'venice_sunset',
  'moonless_golf',
  'studio_small_08',
  'forest_slope',
  'kloofendal_48d_partly_cloudy',
  'winter_evening',
])

const HDRI_WANT = [
  'aarfontein_dusk',
  'alps_field',
  'spruit_sunrise',
  'pink_sunrise',
  'qwantani_noon',
  'studio_small_03',
  'kiara_1_dawn',
  'chinese_garden',
  'wide_street_01',
  'secluded_beach',
  'small_cathedral',
  'night_bridge',
  'umhlanga_sunrise',
  'belvedere_sunrise',
  'evening_road_01',
  'golden_gate_hills',
  'moonlit_golf',
  'photo_studio_loft_hall',
  'indoor_pool',
  'autumn_forest_04',
  'snowy_park_01',
  'urban_alley_01',
  'tropical_beach',
  'machine_shop_01',
  'brown_photostudio_02',
  'empty_warehouse_01',
  'railway_bridge_02',
  'stadium_01',
  'adams_place_bridge',
  'afrikaans_church_exterior',
  'aerodynamics_workshop',
  'ahornsteig',
  'circus_maximus_1',
  'venice_dawn_1',
  'syferfontein_1d_clear',
]

function shortId(ph, used) {
  const parts = ph.replace(/_0+/g, '_').split('_').filter(Boolean)
  let id = parts.slice(0, 2).join('_')
  if (id.length > 16) id = id.slice(0, 16)
  id = id.replace(/[^a-z0-9_]/g, '')
  if (!id || used.has(id)) {
    id = parts.slice(0, 3).join('_').slice(0, 18)
  }
  let n = 2
  let cand = id
  while (used.has(cand)) {
    cand = `${id}${n}`
    n++
  }
  used.add(cand)
  return cand
}

function bucketOf(id, cats) {
  const s = `${id} ${(cats || []).join(' ')}`.toLowerCase()
  if (/aerial|satellite/.test(s)) return 'skip'
  if (/fabric|leather|cloth|carpet|textile/.test(s)) return 'fabric'
  if (/wood|plank|bark|parquet/.test(s)) return 'wood'
  if (/metal|iron|steel|rust|copper|brass|gold/.test(s)) return 'metal'
  if (/brick|castle|masonry/.test(s)) return 'brick'
  if (/rock|stone|slate|granite|marble|cobble/.test(s)) return 'rock'
  if (/ground|dirt|mud|soil|gravel|sand|grass|snow|moss/.test(s)) return 'ground'
  if (/roof|shingle|tile/.test(s)) return 'roof'
  if (/paint|plaster|wall|stucco|concrete/.test(s)) return 'wall'
  if (/asphalt|road|pavement/.test(s)) return 'road'
  return 'other'
}

async function fetchJson(url) {
  const res = await fetch(url, UA)
  if (!res.ok) throw new Error(`${url} → ${res.status}`)
  return res.json()
}

async function hasPbr1k(ph) {
  const files = await fetchJson(`${API}/files/${ph}`)
  const diff = files.Diffuse?.['1k']
  const nor = files.nor_gl?.['1k']
  const rough = files.Rough?.['1k']
  const ok = Boolean(
    (diff?.jpg?.url || diff?.png?.url) &&
      (nor?.jpg?.url || nor?.png?.url) &&
      (rough?.jpg?.url || rough?.png?.url),
  )
  return ok
}

async function hasTonemapped(ph) {
  const files = await fetchJson(`${API}/files/${ph}`)
  return Boolean(files.tonemapped?.url)
}

async function main() {
  const textures = await fetchJson(`${API}/assets?t=textures`)
  const hdris = await fetchJson(`${API}/assets?t=hdris`)
  const byBucket = {
    fabric: [],
    wood: [],
    metal: [],
    brick: [],
    rock: [],
    ground: [],
    roof: [],
    wall: [],
    road: [],
    other: [],
  }
  for (const [id, meta] of Object.entries(textures)) {
    if (USED_PBR.has(id)) continue
    const b = bucketOf(id, meta.categories)
    if (b === 'skip') continue
    byBucket[b].push(id)
  }
  for (const k of Object.keys(byBucket)) byBucket[k].sort()

  const quotas = {
    ground: 10,
    wall: 8,
    wood: 8,
    metal: 8,
    rock: 8,
    fabric: 6,
    brick: 6,
    roof: 6,
    road: 4,
    other: 4,
  }

  function family(id) {
    return id.split('_').slice(0, 2).join('_')
  }

  function takeDiverse(pool, n, already) {
    const out = []
    const fams = new Set(already.map((p) => family(p.ph)))
    for (const id of pool) {
      if (out.length >= n) break
      const fam = family(id)
      if (fams.has(fam)) continue
      fams.add(fam)
      out.push(id)
    }
    if (out.length < n) {
      for (const id of pool) {
        if (out.length >= n) break
        if (out.includes(id)) continue
        out.push(id)
      }
    }
    return out
  }

  const picked = []
  for (const [bucket, n] of Object.entries(quotas)) {
    for (const ph of takeDiverse(byBucket[bucket], n, picked.filter((p) => p.bucket === bucket))) {
      picked.push({ ph, bucket })
    }
  }
  const order = Object.keys(byBucket)
  let guard = 0
  while (picked.length < 110 && guard < 4000) {
    const bucket = order[guard % order.length]
    const used = new Set(picked.map((p) => p.ph))
    const next = takeDiverse(
      byBucket[bucket].filter((id) => !used.has(id)),
      1,
      picked,
    )[0]
    if (next) picked.push({ ph: next, bucket })
    guard++
  }

  async function poolMap(items, limit, fn) {
    const out = []
    let i = 0
    async function worker() {
      while (i < items.length) {
        const idx = i++
        out[idx] = await fn(items[idx], idx)
      }
    }
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
    return out
  }

  const extraCandidates = picked.slice(0, 120)
  const pbrFlags = await poolMap(extraCandidates, 8, async (row) => {
    try {
      const ok = await hasPbr1k(row.ph)
      console.log(`pbr ${ok ? 'ok' : 'skip'} ${row.ph}`)
      return ok ? row : null
    } catch (e) {
      console.log(`pbr skip ${row.ph} ${e.message}`)
      return null
    }
  })
  const idUsed = new Set([
    'grass',
    'dirt',
    'sand',
    'stone',
    'brick',
    'wood',
    'metal',
    'paint',
    'roof',
    'asphalt',
    'snow',
    'foliage',
    'cobble',
    'castle',
    'bark',
    'rust',
    'tiles',
  ])
  const verified = []
  for (const row of pbrFlags) {
    if (!row || verified.length >= 68) continue
    verified.push({
      id: shortId(row.ph, idUsed),
      ph: row.ph,
      bucket: row.bucket,
    })
  }
  if (verified.length < 68) {
    throw new Error(`only verified ${verified.length} extra PBR (need 68)`)
  }

  const hdriIdUsed = new Set(['day', 'sunset', 'night', 'studio', 'forest', 'overcast', 'snow'])
  const hdriPool = [
    ...HDRI_WANT.filter((id) => hdris[id] && !USED_HDRI.has(id)),
    ...Object.keys(hdris)
      .filter((id) => !USED_HDRI.has(id) && !HDRI_WANT.includes(id))
      .filter((id) => !/^abandoned_/.test(id) && !/aerial/.test(id)),
  ].slice(0, 80)
  const hdriFlags = await poolMap(hdriPool, 8, async (ph) => {
    try {
      const ok = await hasTonemapped(ph)
      console.log(`hdri ${ok ? 'ok' : 'skip'} ${ph}`)
      return ok ? ph : null
    } catch (e) {
      console.log(`hdri skip ${ph} ${e.message}`)
      return null
    }
  })
  const hdriVerified = []
  for (const ph of hdriFlags) {
    if (!ph || hdriVerified.length >= 28) continue
    hdriVerified.push({ id: shortId(ph, hdriIdUsed), ph })
  }
  if (hdriVerified.length < 28) {
    throw new Error(`only verified ${hdriVerified.length} extra HDRI (need 28)`)
  }

  const payload = {
    pbrExtra: verified.slice(0, 68),
    hdriExtra: hdriVerified.slice(0, 28),
  }
  writeFileSync(OUT, JSON.stringify(payload, null, 2) + '\n')
  console.log(
    JSON.stringify({
      ok: true,
      pbrExtra: payload.pbrExtra.length,
      hdriExtra: payload.hdriExtra.length,
      buckets: Object.fromEntries(
        Object.keys(quotas).map((b) => [b, payload.pbrExtra.filter((x) => x.bucket === b).length]),
      ),
      out: OUT,
    }),
  )
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
