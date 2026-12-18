import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { getActor2dStudioFiles } from './actor2dStudioApp.ts'

const here = dirname(fileURLToPath(import.meta.url))

function loadStudioLibs() {
  const files = [
    'p2aPack.js',
    'p2aSchema.js',
    'motionEdit.js',
    'paramEdit.js',
    'expressionEdit.js',
    'physicsEdit.js',
    'lipEdit.js',
    'deformEdit.js',
  ]
  for (const name of files) {
    new Function(readFileSync(join(here, 'actor2d-studio/lib', name), 'utf8'))()
  }
  return globalThis as typeof globalThis & {
    PocketActor2DPack: {
      defaultState: () => Record<string, unknown>
      stateToBundle: (state: Record<string, unknown>) => { manifest: { name: string } }
      defaultWeights: (cols: number, rows: number, bone: string) => Array<Array<{ bone: string; w: number }>>
      paintMeshWeights: (
        part: Record<string, unknown>,
        brushBone: string,
        nx: number,
        ny: number,
        radius: number,
        strength: number,
      ) => void
      weightForBone: (entry: Array<{ bone: string; w: number }> | undefined, boneId: string) => number
      gridCellTouchesCutout: (
        cutout: number[][] | null,
        cx: number,
        cy: number,
        cols: number,
        rows: number,
      ) => boolean
    }
    PocketActor2DSchema: { decoratePack: (pack: unknown) => unknown }
    PocketActor2DMotionEdit: {
      add: (state: Record<string, unknown>, spec: Record<string, unknown>) => string
      list: (state: Record<string, unknown>) => string[]
      setKey: (
        state: Record<string, unknown>,
        id: string,
        track: Record<string, string>,
        time: number,
        value: number,
      ) => unknown
    }
    PocketActor2DExpressionEdit: {
      add: (state: Record<string, unknown>, spec: Record<string, unknown>) => string
      capture: (state: Record<string, unknown>, id: string, params: Record<string, number>) => unknown
      list: (state: Record<string, unknown>) => string[]
    }
    PocketActor2DPhysicsEdit: {
      addGroup: (state: Record<string, unknown>, spec: Record<string, unknown>) => string
      setGroup: (state: Record<string, unknown>, id: string, patch: Record<string, unknown>) => unknown
      addNode: (state: Record<string, unknown>, id: string, spec: Record<string, unknown>) => unknown
      get: (state: Record<string, unknown>, id: string) => { input?: { param?: string }; nodes?: unknown[] } | null
      list: (state: Record<string, unknown>) => string[]
    }
    PocketActor2DLipEdit: {
      setViseme: (state: Record<string, unknown>, id: string, params: Record<string, number>) => string
      setVisemeParam: (state: Record<string, unknown>, id: string, paramId: string, value: number) => string
      get: (state: Record<string, unknown>, id: string) => Record<string, number> | null
      list: (state: Record<string, unknown>) => string[]
    }
    PocketActor2DDeformEdit: {
      addDeformer: (state: Record<string, unknown>, spec: Record<string, unknown>) => string
      setClip: (state: Record<string, unknown>, partId: string, maskId: string) => unknown
      setPoints: (state: Record<string, unknown>, id: string, points: number[][]) => unknown
      setTargets: (state: Record<string, unknown>, id: string, targets: string[]) => unknown
      get: (state: Record<string, unknown>, id: string) => { points?: number[][]; targets?: string[] } | null
      list: (state: Record<string, unknown>) => string[]
      ensureFaceWarp: (state: Record<string, unknown>) => string
      facePart: (state: Record<string, unknown>) => { id: string; mesh?: { enabled?: boolean; cols?: number } } | null
      seedLookX: (sign: number) => number[][]
      seedLookY: (sign: number) => number[][]
      seedNod: () => number[][]
    }
    PocketActor2DParamEdit: {
      add: (state: Record<string, unknown>, spec: Record<string, unknown>) => string
      setKeyform: (state: Record<string, unknown>, id: string, kf: unknown) => unknown
      captureKeyform: (state: Record<string, unknown>, id: string, value: number, snap: unknown) => unknown
      list: (state: Record<string, unknown>) => string[]
      paramByRole: (state: Record<string, unknown>, role: string) => string
      ensureLookAndNod: (
        state: Record<string, unknown>,
        opts: { look?: boolean; nod?: boolean },
      ) => { deformerId: string; lookX: string; lookY: string; nod: string } | null
      ensureMouth: (state: Record<string, unknown>) => { deformerId: string; mouth: string } | null
    }
  }
}

describe('actor2d studio make modules', () => {
  it('mutates state without hardcoded motion names', () => {
    const g = loadStudioLibs()
    const state = g.PocketActor2DPack.defaultState() as Record<string, unknown> & {
      parts: Array<{ id: string }>
    }
    state.parts = [{ id: 'cloth' }]
    const motionId = g.PocketActor2DMotionEdit.add(state, {
      id: 'stride',
      duration: 1.2,
      loop: true,
    })
    g.PocketActor2DMotionEdit.setKey(
      state,
      motionId,
      { target: 'bone', id: 'calf', prop: 'x' },
      0.5,
      12,
    )
    const paramId = g.PocketActor2DParamEdit.add(state, {
      id: 'gazeH',
      min: -1,
      max: 1,
      role: 'lookX',
    })
    g.PocketActor2DParamEdit.setKeyform(state, paramId, {
      value: 1,
      bones: { neck: { rotation: 20 } },
    })
    const exprId = g.PocketActor2DExpressionEdit.add(state, {
      id: 'grin',
      params: { mouthOpen: 0.4 },
    })
    const physId = g.PocketActor2DPhysicsEdit.addGroup(state, { id: 'tassel' })
    const visemeId = g.PocketActor2DLipEdit.setViseme(state, 'phonemeAh', {
      mouthOpen: 0.9,
    })
    const deformId = g.PocketActor2DDeformEdit.addDeformer(state, {
      id: 'warp',
      targets: ['cloth'],
    })
    g.PocketActor2DDeformEdit.setClip(state, 'cloth', 'lidMask')
    assert.equal(motionId, 'stride')
    assert.deepEqual(g.PocketActor2DMotionEdit.list(state), ['stride'])
    assert.equal(paramId, 'gazeH')
    assert.equal(exprId, 'grin')
    assert.equal(physId, 'tassel')
    assert.equal(visemeId, 'phonemeAh')
    assert.equal(deformId, 'warp')
    assert.deepEqual((state.parts[0] as { clip?: { mask: string } }).clip, {
      mask: 'lidMask',
    })
  })

  it('paintMeshWeights skips vertices outside cutout', () => {
    const g = loadStudioLibs()
    const Pack = g.PocketActor2DPack
    const cutout = [
      [0.25, 0.2],
      [0.75, 0.2],
      [0.5, 0.85],
    ]
    const part = {
      bone: 'head',
      cutout,
      mesh: {
        enabled: true,
        cols: 4,
        rows: 4,
        weights: Pack.defaultWeights(4, 4, 'head'),
      },
    }
    const corner = part.mesh.weights[0]
    const before = JSON.stringify(corner)
    Pack.paintMeshWeights(part, 'neck', 0, 0, 0.45, 1)
    assert.equal(JSON.stringify(part.mesh.weights[0]), before)
    assert.equal(Pack.gridCellTouchesCutout(cutout, 0, 3, 4, 4), false)
    assert.equal(Pack.gridCellTouchesCutout(cutout, 2, 1, 4, 4), true)
    const midVi = 2 * 5 + 2
    Pack.paintMeshWeights(part, 'neck', 0.5, 0.4, 0.3, 1)
    assert.ok(Pack.weightForBone(part.mesh.weights[midVi], 'neck') > 0)
  })

  it('stateToBundle writes the character name', () => {
    const g = loadStudioLibs()
    const state = g.PocketActor2DPack.defaultState() as Record<string, unknown>
    state.name = '小杏'
    const bundle = g.PocketActor2DPack.stateToBundle(state) as {
      manifest: { name: string }
    }
    assert.equal(bundle.manifest.name, '小杏')
    state.name = ''
    const unnamed = g.PocketActor2DPack.stateToBundle(state) as {
      manifest: { name: string }
    }
    assert.equal(unnamed.manifest.name, '未命名角色')
  })

  it('ensureLookAndNod writes face warp keyforms and tap nod', () => {
    const g = loadStudioLibs()
    const state = g.PocketActor2DPack.defaultState() as Record<string, unknown> & {
      bones: Array<{ id: string; parent: string | null; x: number; y: number; rotation: number }>
      parts: Array<Record<string, unknown>>
      motions?: Record<string, { tracks?: Array<{ target: string; id: string }> }>
      params?: Record<
        string,
        {
          bind?: unknown[]
          keyforms?: Array<{ deformers?: unknown; value?: number }>
          role?: string
          min?: number
          max?: number
          default?: number
        }
      >
    }
    state.bones.push({ id: 'head', parent: 'root', x: 0, y: 40, rotation: 0 })
    state.parts = [
      {
        id: 'face',
        bone: 'head',
        width: 80,
        height: 80,
        originX: 0.5,
        originY: 0.5,
      },
    ]
    state.params = {
      AngleX: {
        min: -25,
        max: 25,
        default: 0,
        role: 'lookX',
        bind: [{ bone: 'head', prop: 'rotation.z', scale: 1 }],
      },
    }
    const look = g.PocketActor2DParamEdit.ensureLookAndNod(state, { look: true })
    assert.ok(look)
    assert.equal(look?.deformerId, 'face')
    assert.equal(look?.lookX, 'AngleX')
    assert.equal(g.PocketActor2DDeformEdit.list(state).indexOf('face') >= 0, true)
    const face = g.PocketActor2DDeformEdit.facePart(state)
    assert.ok(face && face.mesh && face.mesh.enabled)
    assert.ok((face?.mesh?.cols || 0) >= 4)
    assert.deepEqual(state.params.AngleX.bind, [])
    assert.ok(state.params.AngleX.keyforms?.some((row) => row.deformers))
    const nod = g.PocketActor2DParamEdit.ensureLookAndNod(state, { nod: true })
    assert.equal(nod?.nod, 'nod')
    assert.equal(state.motions?.tap?.tracks?.[0]?.target, 'param')
    assert.equal(state.motions?.tap?.tracks?.[0]?.id, 'nod')
    assert.deepEqual(g.PocketActor2DDeformEdit.seedLookX(-1)[2], [0, 1])
    assert.deepEqual(g.PocketActor2DDeformEdit.seedLookX(-1)[3], [1, 1])
    assert.deepEqual(g.PocketActor2DDeformEdit.seedLookX(1)[2], [0, 1])
    assert.deepEqual(g.PocketActor2DDeformEdit.seedLookY(-1)[2], [0, 1])
    assert.deepEqual(g.PocketActor2DDeformEdit.seedNod()[0][1] > 0.1, true)
    assert.equal((state as { tapRole?: string }).tapRole, 'tap')
    assert.ok(state.params.nod?.keyforms?.some((row) => row.deformers))
    const mouth = g.PocketActor2DParamEdit.ensureMouth(state)
    assert.ok(mouth)
    assert.equal(g.PocketActor2DParamEdit.paramByRole(state, 'mouth'), mouth?.mouth)
    assert.ok(state.params[mouth!.mouth]?.keyforms?.some((row) => row.deformers))
    g.PocketActor2DParamEdit.captureKeyform(state, mouth!.mouth, 0.5, {
      boneDeltas: { head: { rotation: 8 } },
      deformers: { face: { points: [[0, 0], [1, 0], [0, 1], [1, 1]] } },
    })
    const mouthDef = state.params[mouth!.mouth]
    assert.ok(mouthDef?.keyforms?.some((row) => row.value === 0.5 && row.deformers))
  })

  it('captures expression physics lip and deformer edits', () => {
    const g = loadStudioLibs()
    const state = g.PocketActor2DPack.defaultState() as Record<string, unknown> & {
      parts: Array<{ id: string; clip?: { mask: string } }>
      bones: Array<{ id: string }>
    }
    state.parts = [{ id: 'cloth' }]
    const exprId = g.PocketActor2DExpressionEdit.add(state, { id: 'grin', params: {} })
    g.PocketActor2DExpressionEdit.capture(state, exprId, { mouthOpen: 0.7 })
    const physId = g.PocketActor2DPhysicsEdit.addGroup(state, { id: 'hair' })
    g.PocketActor2DPhysicsEdit.setGroup(state, physId, {
      input: { param: 'AngleX' },
      output: { bone: 'head', prop: 'rotation' },
    })
    g.PocketActor2DPhysicsEdit.addNode(state, physId, { stiffness: 12 })
    const group = g.PocketActor2DPhysicsEdit.get(state, physId)
    assert.equal(group?.input?.param, 'AngleX')
    assert.equal((group?.nodes || []).length, 2)
    g.PocketActor2DLipEdit.setViseme(state, 'phonemeAh', { mouthOpen: 0.2 })
    g.PocketActor2DLipEdit.setVisemeParam(state, 'phonemeAh', 'mouthOpen', 0.9)
    assert.equal(g.PocketActor2DLipEdit.get(state, 'phonemeAh')?.mouthOpen, 0.9)
    const deformId = g.PocketActor2DDeformEdit.addDeformer(state, {
      id: 'warp',
      targets: ['cloth'],
    })
    g.PocketActor2DDeformEdit.setPoints(state, deformId, [
      [0.1, 0],
      [0.9, 0],
      [0, 1],
      [1, 1],
    ])
    g.PocketActor2DDeformEdit.setTargets(state, deformId, ['cloth'])
    const deform = g.PocketActor2DDeformEdit.get(state, deformId)
    assert.deepEqual(deform?.points?.[0], [0.1, 0])
    assert.deepEqual(deform?.targets, ['cloth'])
  })

  it('packs studio modules into the official template files', () => {
    const files = getActor2dStudioFiles()
    assert.match(files['lib/actor2dCore.js'] || '', /PocketActor2DPose/)
    assert.match(files['lib/p2aPack.js'] || '', /PocketActor2DMotionEdit/)
    assert.match(files['lib/p2aPack.js'] || '', /PocketActor2DSchema/)
    assert.match(files['main.js'] || '', /PocketActor2DStudio/)
    assert.match(files['main.js'] || '', /data-step="make"/)
    assert.match(files['main.js'] || '', /视线跟随/)
    assert.match(files['main.js'] || '', /textContent = '加上'/)
    assert.match(files['main.js'] || '', /btn-face-nod/)
    assert.match(files['main.js'] || '', /make-add-name/)
    assert.match(files['main.js'] || '', /make-kinds-main/)
    assert.match(files['main.js'] || '', /def\.role !== 'lookX'/)
    assert.match(files['main.js'] || '', /make-setup/)
    assert.match(files['main.js'] || '', /make-ends/)
    assert.match(files['styles.css'] || '', /\.make-ends/)
    assert.match(files['styles.css'] || '', /\.make-add/)
    assert.match(files['index.html'] || '', /视线跟随和低头/)
    assert.match(files['index.html'] || '', /回「网格」把额头、眉心、脸正中抹给 head/)
    assert.match(files['lib/p2aPack.js'] || '', /ensureLookAndNod/)
    assert.match(files['lib/p2aPack.js'] || '', /ensureMouth/)
    assert.match(files['lib/p2aPack.js'] || '', /captureKeyform/)
    assert.match(files['lib/p2aPack.js'] || '', /setVisemeParam/)
    assert.match(files['lib/p2aPack.js'] || '', /setPoints/)
    assert.match(files['lib/actor2dCore.js'] || '', /keyformDeformers/)
    assert.match(files['main.js'] || '', /记下当前形状/)
    assert.match(files['main.js'] || '', /加上嘴|textContent = '加上'/)
    assert.match(files['main.js'] || '', /刚度/)
    assert.match(files['main.js'] || '', /persistDeformer/)
    assert.match(files['main.js'] || '', /记下当前参数/)
    assert.match(files['main.js'] || '', /if \(kind === 'deform'\) return/)
  })
})
