import {
  addLayer,
  addShape,
  addSlice,
  deleteLayer,
  paintStrokeOnLayer,
  deleteShapes,
  fillRegion,
  reorderLayer,
  setCanvasSize,
  setKind,
  setName,
  setRasterLayer,
  setSelection,
  snapshotForAgent,
  updateLayer,
  updateShape,
} from '../doc/ops.ts'
import { applyGrassTile } from './planner.ts'
import {
  measureLayer,
  parseRefineAction,
  refineSubjectOnDoc,
  requireSubjectSession,
  subjectHints,
} from '../doc/critique.ts'
import { paintMassOnLayer, type MassRole } from '../doc/mass.ts'
import { parseForm, parseMaterial } from '../doc/materials.ts'
import { sampleReference } from '../doc/sample.ts'
import { adjustSubjectOnDoc, paintSubjectOnDoc } from '../doc/subject.ts'
import { rasterizeLayer } from '../doc/raster.ts'
import { brushFromPreset } from '../doc/presets.ts'
import type { BrushSettings } from '../doc/brush.ts'
import type { DrawDoc, ShapeKind, SubjectPartId } from '../doc/types.ts'

export const TOOL_DEFS = [
  {
    type: 'function',
    function: {
      name: 'doc_get',
      description: '读取当前画稿（图层、形状、选中）。改之前先看。',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'layer_add',
      description: '新建一层。',
      parameters: {
        type: 'object',
        properties: { name: { type: 'string' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'layer_update',
      description: '改图层名、显隐或透明度。',
      parameters: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          visible: { type: 'boolean' },
          opacity: { type: 'number' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'layer_delete',
      description: '删除一层。至少留一层。',
      parameters: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'string' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'layer_reorder',
      description: '调整图层顺序。',
      parameters: {
        type: 'object',
        required: ['id', 'toIndex'],
        properties: { id: { type: 'string' }, toIndex: { type: 'number' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'shape_add',
      description: '加矩形或椭圆。',
      parameters: {
        type: 'object',
        required: ['kind'],
        properties: {
          kind: { type: 'string', enum: ['rect', 'ellipse'] },
          x: { type: 'number' },
          y: { type: 'number' },
          w: { type: 'number' },
          h: { type: 'number' },
          fill: { type: 'string' },
          layerId: { type: 'string' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'shape_update',
      description: '改已有形状。',
      parameters: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string' },
          x: { type: 'number' },
          y: { type: 'number' },
          w: { type: 'number' },
          h: { type: 'number' },
          fill: { type: 'string' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'shape_delete',
      description: '删除形状。',
      parameters: {
        type: 'object',
        required: ['ids'],
        properties: { ids: { type: 'array', items: { type: 'string' } } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'fill_region',
      description: '用色铺满当前层。',
      parameters: {
        type: 'object',
        required: ['fill'],
        properties: { fill: { type: 'string' }, layerId: { type: 'string' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'select_set',
      description: '改当前选中图层或形状。',
      parameters: {
        type: 'object',
        properties: {
          layerId: { type: 'string' },
          shapeIds: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'canvas_resize',
      description: '改画布边长，最大 2048。',
      parameters: {
        type: 'object',
        required: ['width', 'height'],
        properties: { width: { type: 'number' }, height: { type: 'number' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'preset_tile',
      description: '做成 4×4 地砖。',
      parameters: {
        type: 'object',
        properties: { fill: { type: 'string' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'slice_add',
      description: '加一块切片，用于图集。',
      parameters: {
        type: 'object',
        required: ['x', 'y', 'w', 'h'],
        properties: {
          name: { type: 'string' },
          x: { type: 'number' },
          y: { type: 'number' },
          w: { type: 'number' },
          h: { type: 'number' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'stroke_paint',
      description: '用笔刷或橡皮在当前层画一笔。整物体用 paint_subject；只补一笔提边或高光时用这个。',
      parameters: {
        type: 'object',
        required: ['points'],
        properties: {
          points: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                x: { type: 'number' },
                y: { type: 'number' },
                pressure: { type: 'number' },
              },
            },
          },
          preset: { type: 'string' },
          size: { type: 'number' },
          hardness: { type: 'number' },
          opacity: { type: 'number' },
          flow: { type: 'number' },
          spacing: { type: 'number' },
          angle: { type: 'number' },
          roundness: { type: 'number' },
          scatter: { type: 'number' },
          texture: { type: 'number' },
          smoothing: { type: 'number' },
          wet: { type: 'number' },
          pickup: { type: 'number' },
          color: { type: 'string' },
          erase: { type: 'boolean' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'mass_paint',
      description: '在椭圆里再用油画笔铺一块色。整物体必须用 paint_subject，不要用这个叠明暗。',
      parameters: {
        type: 'object',
        required: ['x', 'y', 'w', 'h', 'color'],
        properties: {
          x: { type: 'number' },
          y: { type: 'number' },
          w: { type: 'number' },
          h: { type: 'number' },
          color: { type: 'string' },
          role: { type: 'string', enum: ['ground', 'local', 'shadow', 'light'] },
          layerId: { type: 'string' },
          direction: { type: 'number' },
          preset: { type: 'string' },
          wet: { type: 'number' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'paint_subject',
      description:
        '一次按光照铺完整幅物体。必须写 form（苹果 apple 不要 blob）。有桌面写 ground，光向写 lightAngle（225=左上）。不要拆成多次 mass_paint。',
      parameters: {
        type: 'object',
        required: ['x', 'y', 'w', 'h', 'local', 'form'],
        properties: {
          x: { type: 'number' },
          y: { type: 'number' },
          w: { type: 'number' },
          h: { type: 'number' },
          local: { type: 'string' },
          form: { type: 'string', enum: ['apple', 'pear', 'bottle', 'blob'] },
          material: { type: 'string', enum: ['fruit', 'metal', 'glass', 'cloth', 'skin', 'paint'] },
          shadow: { type: 'string' },
          light: { type: 'string' },
          accent: { type: 'string' },
          ground: { type: 'string' },
          lightAngle: { type: 'number' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'refine_subject',
      description:
        '按具名动作改刚铺的物体，不要报坐标。每轮最多一次。只做 tool hints 点名的动作；edgeContrast 为 0 不要 tighten_edge。',
      parameters: {
        type: 'object',
        required: ['action'],
        properties: {
          action: {
            type: 'string',
            enum: [
              'highlight_smaller',
              'highlight_brighter',
              'darken_shadow',
              'tighten_edge',
              'lift_light',
              'accent_stronger',
              'wet_blend',
            ],
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'adjust_subject',
      description:
        '点名刚铺的部件再铺一次。part=stem|leaf|body，op=attach 接回关节、nudge 加 dx/dy、calm 把果身收圆。不要为了接蒂再 paint_subject。',
      parameters: {
        type: 'object',
        required: ['part', 'op'],
        properties: {
          part: { type: 'string', enum: ['stem', 'leaf', 'body'] },
          op: { type: 'string', enum: ['attach', 'nudge', 'calm'] },
          dx: { type: 'number' },
          dy: { type: 'number' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'sample_reference',
      description: '从当前或指定栅格层取样色和光向，不把图贴进画布。',
      parameters: {
        type: 'object',
        properties: { layerId: { type: 'string' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'doc_name',
      description: '改画稿名称。',
      parameters: {
        type: 'object',
        required: ['name'],
        properties: { name: { type: 'string' } },
      },
    },
  },
] as const

export function executeOp(
  doc: DrawDoc,
  name: string,
  args: Record<string, unknown>,
): { doc: DrawDoc; result: unknown } {
  switch (name) {
    case 'doc_get':
      return { doc, result: snapshotForAgent(doc) }
    case 'layer_add':
      return { doc: addLayer(doc, str(args.name)), result: 'ok' }
    case 'layer_update':
      return {
        doc: updateLayer(doc, mustStr(args.id, 'id'), {
          name: str(args.name),
          visible: bool(args.visible),
          opacity: num(args.opacity),
        }),
        result: 'ok',
      }
    case 'layer_delete':
      return { doc: deleteLayer(doc, mustStr(args.id, 'id')), result: 'ok' }
    case 'layer_reorder':
      return {
        doc: reorderLayer(doc, mustStr(args.id, 'id'), mustNum(args.toIndex, 'toIndex')),
        result: 'ok',
      }
    case 'shape_add':
      return {
        doc: addShape(doc, {
          kind: args.kind === 'ellipse' ? 'ellipse' : ('rect' as ShapeKind),
          x: num(args.x),
          y: num(args.y),
          w: num(args.w),
          h: num(args.h),
          fill: str(args.fill),
          layerId: str(args.layerId),
        }),
        result: 'ok',
      }
    case 'shape_update':
      return {
        doc: updateShape(doc, mustStr(args.id, 'id'), {
          x: num(args.x),
          y: num(args.y),
          w: num(args.w),
          h: num(args.h),
          fill: str(args.fill),
        }),
        result: 'ok',
      }
    case 'shape_delete':
      return { doc: deleteShapes(doc, strList(args.ids)), result: 'ok' }
    case 'fill_region':
      return { doc: fillRegion(doc, mustStr(args.fill, 'fill'), str(args.layerId)), result: 'ok' }
    case 'select_set':
      return {
        doc: setSelection(doc, { layerId: str(args.layerId), shapeIds: strList(args.shapeIds) }),
        result: 'ok',
      }
    case 'canvas_resize':
      return {
        doc: setCanvasSize(doc, mustNum(args.width, 'width'), mustNum(args.height, 'height')),
        result: 'ok',
      }
    case 'preset_tile':
      return { doc: applyGrassTile(setKind(doc, 'tile'), str(args.fill) || '#2f6f4e'), result: 'ok' }
    case 'slice_add':
      return {
        doc: addSlice(doc, {
          name: str(args.name),
          x: mustNum(args.x, 'x'),
          y: mustNum(args.y, 'y'),
          w: mustNum(args.w, 'w'),
          h: mustNum(args.h, 'h'),
        }),
        result: 'ok',
      }
    case 'mass_paint': {
      const roleRaw = str(args.role)
      const role: MassRole | undefined =
        roleRaw === 'ground' || roleRaw === 'local' || roleRaw === 'shadow' || roleRaw === 'light'
          ? roleRaw
          : undefined
      return {
        doc: paintMassOnLayer(doc, {
          x: mustNum(args.x, 'x'),
          y: mustNum(args.y, 'y'),
          w: mustNum(args.w, 'w'),
          h: mustNum(args.h, 'h'),
          color: mustStr(args.color, 'color'),
          role,
          layerId: str(args.layerId),
          direction: num(args.direction),
          preset: str(args.preset),
          wet: num(args.wet),
        }),
        result: 'ok',
      }
    }
    case 'paint_subject': {
      const painted = paintSubjectOnDoc(doc, {
        x: mustNum(args.x, 'x'),
        y: mustNum(args.y, 'y'),
        w: mustNum(args.w, 'w'),
        h: mustNum(args.h, 'h'),
        local: mustStr(args.local, 'local'),
        form: parseForm(args.form),
        material: parseMaterial(args.material),
        shadow: str(args.shadow),
        light: str(args.light),
        accent: str(args.accent),
        ground: str(args.ground),
        lightAngle: num(args.lightAngle),
      })
      return {
        doc: painted.doc,
        result: {
          metrics: painted.metrics,
          autoFixes: painted.autoFixes,
          hints: subjectHints(painted.metrics, painted.autoFixes, requireSubjectSession(painted.doc)),
        },
      }
    }
    case 'adjust_subject': {
      const painted = adjustSubjectOnDoc(doc, {
        part: parseSubjectPart(args.part),
        op: parseSubjectOp(args.op),
        dx: num(args.dx),
        dy: num(args.dy),
      })
      const session = requireSubjectSession(painted.doc)
      const metrics = measureLayer(painted.doc, session)
      return {
        doc: painted.doc,
        result: {
          part: args.part,
          op: args.op,
          adjust: painted.adjust,
          metrics,
          hints: subjectHints(metrics, [], session),
        },
      }
    }
    case 'refine_subject': {
      const action = parseRefineAction(args.action)
      const next = refineSubjectOnDoc(doc, action, requireSubjectSession(doc))
      const session = requireSubjectSession(next)
      const metrics = measureLayer(next, session)
      return { doc: next, result: { action, metrics, hints: subjectHints(metrics, [], session) } }
    }
    case 'sample_reference': {
      const layerId = str(args.layerId) || doc.selectedLayerId
      const layer = doc.layers.find((l) => l.id === layerId)
      if (!layer) throw new Error('没有选中的图层')
      return { doc, result: sampleReference(rasterizeLayer(doc, layer), doc.width, doc.height) }
    }
    case 'doc_name':
      return { doc: setName(doc, mustStr(args.name, 'name')), result: 'ok' }
    case 'stroke_paint': {
      const raw = Array.isArray(args.points) ? args.points : []
      const points = raw
        .map((p) => {
          if (!p || typeof p !== 'object') return null
          const rec = p as { x?: unknown; y?: unknown; pressure?: unknown }
          if (typeof rec.x !== 'number' || typeof rec.y !== 'number') return null
          return {
            x: rec.x,
            y: rec.y,
            pressure: typeof rec.pressure === 'number' ? rec.pressure : 0.85,
          }
        })
        .filter((p): p is { x: number; y: number; pressure: number } => Boolean(p))
      return {
        doc: paintStrokeOnLayer(doc, points, brushFromStrokeArgs(args), str(args.layerId)),
        result: 'ok',
      }
    }
    case 'image_place':
      return {
        doc: setRasterLayer(doc, mustStr(args.rgbaB64, 'rgbaB64'), { name: str(args.name) }),
        result: 'ok',
      }
    default:
      throw new Error(`未知工具：${name}`)
  }
}

function brushFromStrokeArgs(args: Record<string, unknown>): BrushSettings {
  const presetName = str(args.preset)
  const base: BrushSettings = presetName
    ? brushFromPreset(presetName, { size: num(args.size) ?? 24, color: str(args.color) })
    : {
        size: num(args.size) ?? 24,
        hardness: num(args.hardness) ?? 0.7,
        opacity: num(args.opacity) ?? 1,
        flow: 1,
        spacing: 0.28,
        color: str(args.color),
      }
  return {
    ...base,
    size: num(args.size) ?? base.size,
    hardness: num(args.hardness) ?? base.hardness,
    opacity: num(args.opacity) ?? base.opacity,
    flow: num(args.flow) ?? base.flow,
    spacing: num(args.spacing) ?? base.spacing,
    angle: num(args.angle) ?? base.angle,
    roundness: num(args.roundness) ?? base.roundness,
    scatter: num(args.scatter) ?? base.scatter,
    texture: num(args.texture) ?? base.texture,
    smoothing: num(args.smoothing) ?? base.smoothing,
    wet: num(args.wet) ?? base.wet,
    pickup: num(args.pickup) ?? base.pickup,
    color: str(args.color) ?? base.color,
    erase: bool(args.erase),
  }
}

function parseSubjectPart(raw: unknown): SubjectPartId {
  if (raw === 'stem' || raw === 'leaf' || raw === 'body') return raw
  throw new Error('要写 part')
}

function parseSubjectOp(raw: unknown): 'attach' | 'nudge' | 'calm' {
  if (raw === 'attach' || raw === 'nudge' || raw === 'calm') return raw
  throw new Error('动作无效')
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined
}
function mustStr(v: unknown, key: string): string {
  if (typeof v !== 'string' || !v) throw new Error(`${key} 必填`)
  return v
}
function num(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined
}
function mustNum(v: unknown, key: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${key} 须为数字`)
  return v
}
function bool(v: unknown): boolean | undefined {
  return typeof v === 'boolean' ? v : undefined
}
function strList(v: unknown): string[] {
  if (!Array.isArray(v)) return []
  return v.filter((x): x is string => typeof x === 'string')
}
