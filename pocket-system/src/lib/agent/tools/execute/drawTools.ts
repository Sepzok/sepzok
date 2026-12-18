import {
  pngDataUrl,
  runSpriteBuild,
  runSpriteEdit,
  summarizeDrawDoc,
} from '../../../draw/hostService.ts'
import type { DrawDoc, SpriteResult } from 'sepzok-draw/core'
import type { ToolCall, ToolResult, WorkspaceState } from '../types.ts'
import { WORKSPACE_MUTATING_TOOLS } from '../schemas.ts'
import { markMutated, noteTurnBodies, parseArgs } from '../workspace.ts'
import { assertWorkspaceFileBudget } from './fileTools.ts'

WORKSPACE_MUTATING_TOOLS.add('sprite_build')
WORKSPACE_MUTATING_TOOLS.add('sprite_edit')
WORKSPACE_MUTATING_TOOLS.add('install_generated_sprite')

type StashedSprite = {
  pngBase64: string
  doc: DrawDoc
  kind?: DrawDoc['kind']
  level?: DrawDoc['level']
}

const lastSpriteByWorkspace = new WeakMap<WorkspaceState, StashedSprite>()

export function peekStashedSprite(workspace: WorkspaceState): StashedSprite | undefined {
  return lastSpriteByWorkspace.get(workspace)
}

function stashSprite(workspace: WorkspaceState, result: SpriteResult): void {
  lastSpriteByWorkspace.set(workspace, {
    pngBase64: result.pngBase64,
    doc: result.doc,
    kind: result.kind,
    level: result.level,
  })
}

function slugSpriteName(name?: string): string {
  const safe = (name || 'generated-sprite').replace(/[^a-zA-Z0-9._-]/g, '-')
  return safe || 'generated-sprite'
}

function writeSpriteFile(workspace: WorkspaceState, pngBase64: string, name?: string): string {
  const path = `assets/${slugSpriteName(name)}.png`
  const next = pngDataUrl(pngBase64)
  assertWorkspaceFileBudget(path, next)
  const before = workspace.files[path] ?? null
  workspace.files[path] = next
  markMutated(workspace)
  noteTurnBodies(workspace, path, before, next)
  return path
}

function formatSpriteToolResult(
  result: SpriteResult,
  kind: 'build' | 'edit',
  path: string,
): string {
  const logs = (result.logs || []).slice(-12).map((line) => String(line).slice(0, 200))
  const encoded = result.pngBase64
  const bytes = Math.ceil((encoded.length * 3) / 4)
  return JSON.stringify({
    ok: true,
    kind,
    logs,
    doc: summarizeDrawDoc(result.doc),
    path,
    pngStaged: true,
    pngBytes: bytes,
    sheet: result.sheet
      ? { frames: result.sheet.frames, path: path.replace(/\.png$/, '.sheet.json') }
      : undefined,
    parts: result.parts
      ? result.parts.map((part) => ({ name: part.name, pngStaged: true }))
      : undefined,
    next: result.sheet
      ? `已写入图集 ${path}（data URL）和帧表。read_file 后按帧裁切，示例 draw-sheet-load。`
      : result.parts
        ? `已写入分层 PNG。交给角色工坊导入，示例 draw-actor-parts。`
        : `已写入 ${path}（data URL）。read_file 后画到 Canvas / WebGL，示例 draw-sprite-load。改外形用 sprite_edit({ prompt })。可再 install_generated_sprite({ name }) 换名。`,
  })
}

function writeSpriteArtifacts(workspace: WorkspaceState, result: SpriteResult, path: string): void {
  if (result.sheet) {
    const sheetPath = path.replace(/\.png$/, '.sheet.json')
    const next = JSON.stringify({
      frames: result.sheet.frames,
    })
    const before = workspace.files[sheetPath] ?? null
    workspace.files[sheetPath] = next
    noteTurnBodies(workspace, sheetPath, before, next)
  }
  if (result.parts) {
    for (const part of result.parts) {
      const partPath = `assets/parts/${slugSpriteName(part.name)}.png`
      const next = pngDataUrl(part.pngBase64)
      assertWorkspaceFileBudget(partPath, next)
      const before = workspace.files[partPath] ?? null
      workspace.files[partPath] = next
      noteTurnBodies(workspace, partPath, before, next)
    }
  }
}

export async function execSpriteBuild(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const { prompt, kind, size, level } = parseArgs<{
    prompt: string
    kind?: DrawDoc['kind']
    size?: number
    level?: DrawDoc['level']
  }>(call.arguments)
  const result = await runSpriteBuild({
    prompt,
    kind: kind || 'icon',
    size,
    level: level || 'shape',
  })
  stashSprite(workspace, result)
  const path = writeSpriteFile(workspace, result.pngBase64)
  writeSpriteArtifacts(workspace, result, path)
  return {
    toolCallId: call.id,
    name: call.name,
    content: formatSpriteToolResult(result, 'build', path),
  }
}

export async function execSpriteEdit(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const { prompt, doc, kind, size, level } = parseArgs<{
    prompt: string
    doc?: DrawDoc
    kind?: DrawDoc['kind']
    size?: number
    level?: DrawDoc['level']
  }>(call.arguments)
  const stashed = lastSpriteByWorkspace.get(workspace)
  const nextDoc = doc || stashed?.doc
  if (!nextDoc) {
    throw new Error('sprite_edit 需要上一轮画稿。请先 sprite_build，或传入 doc。')
  }
  const result = await runSpriteEdit({
    prompt,
    doc: nextDoc,
    kind: kind || nextDoc.kind,
    size,
    level: level || nextDoc.level || 'shape',
  })
  stashSprite(workspace, result)
  const path = writeSpriteFile(workspace, result.pngBase64)
  writeSpriteArtifacts(workspace, result, path)
  return {
    toolCallId: call.id,
    name: call.name,
    content: formatSpriteToolResult(result, 'edit', path),
  }
}

export async function execInstallGeneratedSprite(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const { pngBase64, name } = parseArgs<{
    pngBase64?: string
    name?: string
  }>(call.arguments)
  const staged = lastSpriteByWorkspace.get(workspace)
  const bytes = (pngBase64 || staged?.pngBase64 || '').trim()
  if (!bytes) {
    throw new Error('install_generated_sprite：没有可安装的图。请先 sprite_build。')
  }
  const path = writeSpriteFile(workspace, bytes, name)
  return {
    toolCallId: call.id,
    name: call.name,
    content: `已写入 ${path}（data URL）。srcdoc 请 read_file 后画到 Canvas，勿用相对路径。示例 draw-sprite-load。`,
  }
}
