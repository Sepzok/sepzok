import {
  addLayer,
  addShape,
  addSlice,
  emptyDoc,
  fillRegion,
  setName,
} from '../doc/ops.ts'
import type { DrawDoc } from '../doc/types.ts'

export type LocalStep = { op: string; args: Record<string, unknown> }

export function planLocal(text: string, doc: DrawDoc): LocalStep[] {
  const t = text.trim()
  if (!t) return []
  const steps: LocalStep[] = []

  if (/加一层|新建图层/.test(t)) steps.push({ op: 'layer_add', args: {} })
  if (/填色|铺满/.test(t)) {
    const fill = colorFromText(t) || doc.palette[1] || '#f4f1ea'
    steps.push({ op: 'fill_region', args: { fill } })
  }
  if (/圆形|红圆|圆图标/.test(t)) {
    const fill = colorFromText(t) || '#c45c26'
    steps.push({
      op: 'shape_add',
      args: {
        kind: 'ellipse',
        fill,
        x: Math.round(doc.width * 0.15),
        y: Math.round(doc.height * 0.15),
        w: Math.round(doc.width * 0.7),
        h: Math.round(doc.height * 0.7),
      },
    })
  } else if (/方块|方图标|矩形/.test(t)) {
    const fill = colorFromText(t) || '#3b6ea5'
    steps.push({
      op: 'shape_add',
      args: {
        kind: 'rect',
        fill,
        x: Math.round(doc.width * 0.2),
        y: Math.round(doc.height * 0.2),
        w: Math.round(doc.width * 0.6),
        h: Math.round(doc.height * 0.6),
      },
    })
  } else if (/草砖|16.?格|地砖|瓷砖/.test(t)) {
    steps.push({ op: 'preset_tile', args: { fill: colorFromText(t) || '#2f6f4e' } })
  }

  return steps
}

function colorFromText(text: string): string | null {
  if (/红/.test(text)) return '#c45c26'
  if (/绿|草/.test(text)) return '#2f6f4e'
  if (/蓝/.test(text)) return '#3b6ea5'
  if (/黑/.test(text)) return '#1a1a1a'
  if (/白/.test(text)) return '#f4f1ea'
  if (/黄/.test(text)) return '#d4a017'
  return null
}

export function applyLocalSteps(doc: DrawDoc, steps: LocalStep[]): { doc: DrawDoc; logs: string[] } {
  let next = doc
  const logs: string[] = []
  for (const step of steps) {
    if (step.op === 'layer_add') {
      next = addLayer(next, typeof step.args.name === 'string' ? step.args.name : undefined)
      logs.push('加了一层')
    } else if (step.op === 'fill_region') {
      next = fillRegion(next, String(step.args.fill || '#f4f1ea'))
      logs.push('铺满颜色')
    } else if (step.op === 'shape_add') {
      next = addShape(next, {
        kind: step.args.kind === 'ellipse' ? 'ellipse' : 'rect',
        x: num(step.args.x),
        y: num(step.args.y),
        w: num(step.args.w),
        h: num(step.args.h),
        fill: String(step.args.fill || '#c45c26'),
      })
      logs.push(`加了${step.args.kind === 'ellipse' ? '圆形' : '方块'}`)
    } else if (step.op === 'preset_tile') {
      next = applyGrassTile(next, String(step.args.fill || '#2f6f4e'))
      logs.push('做了地砖')
    } else {
      throw new Error(`未知本地步骤：${step.op}`)
    }
  }
  return { doc: next, logs }
}

function num(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined
}

export function applyGrassTile(doc: DrawDoc, fill: string): DrawDoc {
  let next = fillRegion(doc, fill)
  const gap = Math.max(4, Math.round(doc.width / 16))
  for (let i = 0; i < 16; i += 1) {
    const x = (i % 4) * (doc.width / 4)
    const y = Math.floor(i / 4) * (doc.height / 4)
    next = addShape(next, {
      kind: 'rect',
      x: x + 1,
      y: y + 1,
      w: doc.width / 4 - 2,
      h: doc.height / 4 - 2,
      fill: i % 2 === 0 ? fill : shade(fill, 18),
    })
  }
  next = addSlice(next, { name: '格', x: 0, y: 0, w: gap * 4, h: gap * 4 })
  return setName(next, next.name === '未命名' ? '草砖' : next.name)
}

export function seedFromKind(kind: DrawDoc['kind'], size: number, name?: string): DrawDoc {
  return emptyDoc({ kind, width: size, height: size, name })
}

function shade(hex: string, delta: number): string {
  const n = hex.replace('#', '')
  if (n.length !== 6) return hex
  const ch = (i: number) => Math.max(0, Math.min(255, parseInt(n.slice(i, i + 2), 16) + delta))
  return `#${[0, 2, 4].map((i) => ch(i).toString(16).padStart(2, '0')).join('')}`
}
